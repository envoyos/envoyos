/**
 * How host preferences refresh, merge conflicts and survive outages.
 */
import { assert, it } from "@effect/vitest"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Option } from "effect"
import { FetchHttpClient, HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import { AsyncResult, Atom, AtomRegistry, Reactivity } from "effect/reactivity"

import { homeChanges } from "../src/HomeChanges.ts"
import { preferenceRequest, retainOnOutage } from "../src/Preferences.tsx"

it.effect("a write refreshes only its own resource, while reconnect refreshes every resource", () =>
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

    yield* reactivity.invalidate(queryKeys.runs.changed("r1"))

    assert.deepEqual([...invalidated], ["runs"])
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
    const { values } = yield* preferenceRequest(
      "console",
      { _tag: "Live", origin: "https://api.example.org", csrf: "proof" },
      { "sidebar.pins": ["runs"] },
      { revision: 0, values: { theme: "light" } }
    ).pipe(
      Effect.provide(FetchHttpClient.layer),
      Effect.provideService(FetchHttpClient.Fetch, (url, init) => serve(new Request(url, init)))
    )
    assert.deepStrictEqual(proofs, ["proof", "proof"])
    assert.deepStrictEqual(bodies[1], { revision: 1, scope: "owner", value: { version: 1, values } })
    assert.deepStrictEqual(values, { theme: "dark", "sidebar.pins": ["runs"] })
    assert.deepStrictEqual(
      requests,
      ["POST", "GET", "POST"].map((method) => method + " /system/settings/ui.console")
    )
  }))

it("restores unsent desktop changes only for their owner and preserves newer edits during a save", () => {
  try {
    const editor = homeChanges("alice", sessionStorage)
    editor.stage("home.background", "Kamakura crossing")
    editor.stage("home.v2.layout", { cells: { console: 4 }, dock: ["console"] })
    const sent = editor.read()
    assert.deepStrictEqual(homeChanges("bob", sessionStorage).read(), {})
    assert.deepStrictEqual(homeChanges("local", sessionStorage).read(), {})
    const restored = homeChanges("alice", sessionStorage)
    assert.deepStrictEqual(restored.read(), sent)
    restored.stage("home.background", "Orbital Dawn")
    editor.acknowledge(sent)
    assert.deepStrictEqual(restored.read(), { "home.background": "Orbital Dawn" })
    restored.acknowledge(restored.read())
    assert.deepStrictEqual(restored.read(), {})
  } finally {
    sessionStorage.removeItem("home.pending.alice")
  }
})

it.effect("writes Home settings with a system session and reads the desktop back with a new grant", () =>
  Effect.gen(function*() {
    let value: unknown = { version: 1, values: {} }
    const server = HttpEffect.toWebHandler(Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      assert.strictEqual(request.url, "/system/settings/ui.home")
      if (request.method === "POST") {
        assert.strictEqual(request.headers["x-csrf"], "proof-1")
        const body = yield* request.json.pipe(Effect.orDie)
        assert.deepStrictEqual(body, { revision: 0, scope: "owner", value: { version: 1, values: desktop } })
        value = { version: 1, values: desktop }
      }
      return HttpServerResponse.jsonUnsafe({ key: "ui.home", source: "owner", revision: 0, value })
    }))
    const desktop = { "home.v2.layout": { dock: ["console"], cells: { console: 4 } }, "home.widgets.order": ["clock"] }
    const home = (patch?: typeof desktop) =>
      preferenceRequest("home", {
        _tag: "Live",
        origin: "https://api.example.org",
        csrf: patch ? "proof-1" : "proof-2"
      }, patch).pipe(
        Effect.provide(FetchHttpClient.layer),
        Effect.provideService(FetchHttpClient.Fetch, (url, init) => server(new Request(url, init)))
      )
    yield* home(desktop)
    assert.deepStrictEqual((yield* home()).values, desktop)
  }))

it.effect("Home retains a desktop on 502 but cannot restore it after a revoked session", () =>
  Effect.gen(function*() {
    let status = 200
    const desktop = { "home.background": "Orbital Dawn" }
    const read = preferenceRequest("home", { _tag: "Live", origin: "https://api.example.org", csrf: "proof" }).pipe(
      Effect.provide(FetchHttpClient.layer),
      Effect.provideService(FetchHttpClient.Fetch, async () => {
        if (status === 502) return new Response("Bad gateway", { status })
        if (status === 401) return Response.json({ _tag: "Unauthorized" }, { status })
        return Response.json({ key: "ui.home", source: "owner", revision: 1, value: { version: 1, values: desktop } })
      })
    )
    const atom = retainOnOutage(Atom.make(read.pipe(Effect.map((record) => record.values))))
    const registry = AtomRegistry.make()
    registry.mount(atom)
    assert.deepStrictEqual(yield* AtomRegistry.getResult(registry, atom), desktop)
    for (const [code, expected] of [[502, desktop], [502, desktop], [401, undefined], [502, undefined]] as const) {
      status = code
      registry.refresh(atom)

      const failed = AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true })

      if (code === 401) {
        yield* failed.pipe(expectFailure({ _tag: "Unauthorized" }))
      } else {
        const outage = yield* failed.pipe(expectFailure({ _tag: "HttpClientError" }))

        assert.strictEqual(outage.response?.status, 502)
      }

      const result = registry.get(atom)
      assert.strictEqual(result._tag, "Failure")
      assert.deepStrictEqual(
        Option.getOrUndefined(AsyncResult.value(result)),
        expected
      )
    }
    registry.dispose()
  }))
