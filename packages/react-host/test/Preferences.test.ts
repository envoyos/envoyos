import { assert, it } from "@effect/vitest"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { FetchHttpClient, HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Reactivity } from "effect/reactivity"
import { preferenceRequest } from "../src/Preferences.tsx"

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
