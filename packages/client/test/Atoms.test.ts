/**
 * How API connection atoms treat 401, 403 and preview transports.
 */
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { Atom, AtomRegistry } from "effect/reactivity"

import { EnvoyosApiClient } from "../src/Atoms.ts"
import { apiConnectionAtom, previewOrigin } from "../src/Connection.ts"

// The atom runtime builds its own client, so a global layer is the only way to answer its requests.
let answer = { status: 200, body: {} as unknown }

Atom.runtime.addGlobalLayer(
  Layer.succeed(FetchHttpClient.Fetch, () => Promise.resolve(Response.json(answer.body, { status: answer.status })))
)

const readHost = (onUnauthorized: () => void) => {
  const registry = AtomRegistry.make()
  registry.set(apiConnectionAtom, { _tag: "Live", origin: "https://api.example.test", csrf: "x", onUnauthorized })

  return AtomRegistry.getResult(registry, EnvoyosApiClient.query("installations", "agent", {}))
}

it.effect("signs out when the API answers 401", () =>
  Effect.gen(function*() {
    let signedOut = 0
    answer = { status: 401, body: { _tag: "Unauthorized" } }

    yield* readHost(() => signedOut++).pipe(expectFailure({ _tag: "Unauthorized" }))

    assert.strictEqual(signedOut, 1)
  }))

it.effect("keeps the session when the API answers 403", () =>
  Effect.gen(function*() {
    let signedOut = 0
    answer = { status: 403, body: { _tag: "Forbidden" } }

    yield* Effect.exit(readHost(() => signedOut++))

    assert.strictEqual(signedOut, 0)
  }))

it.effect("sends a preview connection's requests through its own fetch", () =>
  Effect.gen(function*() {
    const urls: Array<string> = []
    answer = { status: 500, body: {} }
    const registry = AtomRegistry.make()
    registry.set(apiConnectionAtom, {
      _tag: "Preview",
      fetch: (input) => {
        urls.push(String(input instanceof Request ? input.url : input))

        return Promise.resolve(Response.json({ _tag: "Unauthorized" }, { status: 401 }))
      }
    })

    yield* AtomRegistry.getResult(registry, EnvoyosApiClient.query("installations", "agent", {})).pipe(
      expectFailure({ _tag: "Unauthorized" })
    )

    assert.deepStrictEqual(urls.map((url) => new URL(url).origin), [previewOrigin])
  }))
