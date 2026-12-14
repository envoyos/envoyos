import { assert, it } from "@effect/vitest"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Deferred, Effect } from "effect"
import { FetchHttpClient, HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Reactivity } from "effect/reactivity"
import { preferenceRequest } from "../src/Preferences.tsx"

import { createRuntime } from "../src/Runtime.tsx"

it.effect("loader and screen share a read until a newer resource revision arrives", () => Effect.gen(function*() {
  const scope = { principal: "owner", app: "studio", grantRevision: "1" }
  const runtime = createRuntime(scope)
  let calls = 0
  const query = runtime.query("file", () => Effect.sync(() => ++calls))
  const route = query("report")
  const release = runtime.registry.mount(route.atom)

  assert.strictEqual(yield* route.preload, 1)
  assert.strictEqual(yield* query("report").preload, 1)

  route.invalidate(2)
  route.invalidate(2)
  assert.strictEqual(yield* route.preload, 2)
  assert.strictEqual(calls, 2)

  route.invalidate()
  assert.strictEqual(yield* route.preload, 3)

  route.invalidate(1)
  assert.strictEqual(yield* route.preload, 4)

  release()
  runtime.revoke()

  assert.isTrue((yield* Effect.exit(route.preload))._tag === "Failure")
}))

it.effect("revoking the grant interrupts a pending write", () => Effect.gen(function*() {
  const runtime = createRuntime({ principal: "owner", app: "studio", grantRevision: "1" })
  const started = yield* Deferred.make<string>()
  const stopped = yield* Deferred.make<void>()

  const command = runtime.mutation((name: string) =>
    Deferred.succeed(started, name).pipe(
      Effect.andThen(Effect.never),
      Effect.onInterrupt(() => Deferred.succeed(stopped, undefined))
    )
  )

  runtime.registry.mount(command.atom)
  runtime.registry.set(command.atom, "report")

  assert.strictEqual(yield* Deferred.await(started), "report")

  runtime.revoke()

  yield* Deferred.await(stopped)
}))

it.effect("a schedule write refreshes its lists and detail, while reconnect refreshes every live resource", () =>
  Effect.gen(function*() {
    const reactivity = yield* Reactivity.make
    const invalidated = new Set<string>()
    const subscriptions = {
      schedules: queryKeys.schedules.list,
      current: queryKeys.schedules.detail("daily"),
      other: queryKeys.schedules.detail("weekly"),
      runs: queryKeys.runs.list
    }
    for (const [name, keys] of Object.entries(subscriptions)) {
      reactivity.registerUnsafe(keys, () => invalidated.add(name))
    }

    yield* reactivity.invalidate(queryKeys.schedules.changed("daily"))

    assert.deepEqual([...invalidated].sort(), ["current", "schedules"])
    invalidated.clear()

    yield* reactivity.invalidate(queryKeys.reconnect)

    assert.deepEqual([...invalidated].sort(), ["current", "other", "runs", "schedules"])
  }))

it.effect("a sidebar change preserves a concurrent appearance update after a revision conflict", () =>
  Effect.gen(function*() {
    let revision = 0
    const requests: Array<string> = []
    const bodies: Array<unknown> = []
    const proofs: Array<string | undefined> = []
    const serve = HttpEffect.toWebHandler(Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      requests.push(request.method + " " + new URL(request.url, "https://api.example.org").pathname)
      const record = {
        key: "ui.console",
        source: "owner",
        revision,
        value: { version: 1, values: { theme: revision ? "dark" : "light" } }
      }
      if (request.method === "GET") return HttpServerResponse.jsonUnsafe(record)
      proofs.push(request.headers["x-csrf"])
      const payload = yield* request.json.pipe(Effect.orDie)
      bodies.push(payload)
      if (!revision++) return HttpServerResponse.jsonUnsafe({ _tag: "Conflict" }, { status: 409 })
      return HttpServerResponse.jsonUnsafe({
        ...record,
        revision,
        value: { version: 1, values: { theme: "dark", "sidebar.pins": ["runs"] } }
      })
    }))
    const values = yield* preferenceRequest(
      "console",
      { origin: "https://api.example.org", csrf: "proof" },
      { "sidebar.pins": ["runs"] }
    ).pipe(Effect.provideService(FetchHttpClient.Fetch, (url, init) => serve(new Request(url, init))))
    assert.deepStrictEqual(proofs, ["proof", "proof"])
    assert.deepStrictEqual(bodies[1], { revision: 1, scope: "owner", value: { version: 1, values } })
    assert.deepStrictEqual(values, { theme: "dark", "sidebar.pins": ["runs"] })
    assert.deepStrictEqual(
      requests,
      ["GET", "POST", "GET", "POST"].map((method) => method + " /system/settings/ui.console")
    )
  }))
