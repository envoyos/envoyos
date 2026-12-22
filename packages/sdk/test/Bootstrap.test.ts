/**
 * How bootstrap fetches and validates the release contract.
 */
import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { FetchHttpClient } from "effect/http"

import { bootstrap } from "../src/Bootstrap.ts"
import { bootstrapSchema } from "../src/Session.ts"

const url = "https://api.example.org/system/bootstrap/home"
const schema = bootstrapSchema(Schema.Struct({ entries: Schema.Int }))
const body = {
  version: 1,
  actor: { id: "owner-1", kind: "owner", fresh: false },
  csrf: "proof",
  installation: "0b6f7c1e-8a52-4c1e-9a7d-3c2f1b0e4d5a",
  grants: ["home"],
  revision: "r1",
  display: { revision: 0, values: {} }
}

const { csrf: _, ...drifted } = body

const serve = (value: unknown) =>
  Effect.provideService(FetchHttpClient.Fetch, (input, init) => {
    const request = new Request(input, init)

    assert.strictEqual(request.url, url)
    assert.strictEqual(request.credentials, "include")
    return Promise.resolve(Response.json(value))
  })

describe("Bootstrap.bootstrap", () => {
  it.effect("fetches the bootstrap itself when the early request found nothing", () =>
    Effect.gen(function*() {
      const session = yield* bootstrap(schema, url, Effect.succeed(null))

      assert.strictEqual(session.csrf, "proof")
    }).pipe(serve(body), Effect.provide(FetchHttpClient.layer)))

  it.effect("reports a body that no longer matches the contract as a stale release", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(bootstrap(schema, url))

      assert.strictEqual(error._tag, "StaleRelease")
    }).pipe(serve(drifted), Effect.provide(FetchHttpClient.layer)))
})
