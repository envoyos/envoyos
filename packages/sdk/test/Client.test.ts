/**
 * The app client reads its session only from its own API prefix.
 */
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"

import { session } from "../src/Client.ts"

it.effect("reads only the app session under its trusted API prefix with credentials", () => Effect.gen(function*() {
  const identity = { actor: { id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", kind: "guest", fresh: true }, csrf: "proof" }
  const result = yield* session("https://api.example.org/journal").pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(FetchHttpClient.Fetch, (url, init) => {
      const request = new Request(url, init)
      assert.strictEqual(request.url, "https://api.example.org/journal/session")
      assert.strictEqual(request.credentials, "include")
      return Promise.resolve(Response.json(identity))
    })
  )
  assert.deepStrictEqual(result, identity)
}))
