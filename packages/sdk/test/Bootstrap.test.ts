/**
 * How bootstrap fetches and validates the release contract.
 */
import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { FetchHttpClient } from "effect/http"

import { bootstrap } from "../src/Bootstrap.ts"
import { InstallationId, PrincipalId } from "../src/Identifiers.ts"
import type { BrowserSession } from "../src/Installation.ts"
import { Actor, bootstrapSchema } from "../src/Session.ts"

const url = "https://api.example.org/system/bootstrap/home"
const schema = bootstrapSchema(Schema.Struct({ entries: Schema.Int }))
const body = {
  version: 1,
  actor: { id: "6ba7b810-9dad-41d1-80b4-00c04fd430c8", kind: "owner", fresh: false },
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

  it.effect("reports a body that is not JSON as a stale release", () =>
    Effect.gen(function*() {
      const page = Effect.succeed(new Response("<!doctype html>", { headers: { "content-type": "text/html" } }))
      const error = yield* Effect.flip(bootstrap(schema, url, page))

      assert.strictEqual(error._tag, "StaleRelease")
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("an independent app may omit its summary, but cannot launch with an oversized one", () =>
    Effect.gen(function*() {
      const schema = bootstrapSchema(Schema.Struct({ note: Schema.String }))
      const session = {
        version: 1,
        actor: { kind: "guest", id: PrincipalId.make("0b6f2c1d-3e4a-4b5c-8d9e-1f2a3b4c5d6e"), fresh: false },
        csrf: "proof",
        grants: ["notes.read"],
        installation: InstallationId.make("6f0d3c1a-2b4e-4c5d-8e9f-0a1b2c3d4e5f"),
        revision: "7",
        display: { revision: 4, values: {} }
      } as const
      const open = (body: unknown) =>
        bootstrap(schema, "https://notes.example.org/bootstrap", Effect.succeed(Response.json(body))).pipe(
          Effect.provide(FetchHttpClient.layer)
        )

      assert.deepStrictEqual(yield* open(session), session)
      const complete = { ...session, summary: { note: "Ready" } }
      assert.deepStrictEqual(yield* open(complete), complete)
      assert.strictEqual(
        (yield* Effect.flip(open({ ...session, summary: { note: "界".repeat(3000) } })))._tag,
        "StaleRelease"
      )
      assert.strictEqual((yield* Effect.flip(open({ ...session, version: 2 })))._tag, "StaleRelease")
    }))
})

describe("Session.Actor", () => {
  it("names the actor by PrincipalId and the guest grant by its own id", () => {
    const actor = Schema.decodeUnknownSync(Actor)({
      id: "0b6f2c1d-3e4a-4b5c-8d9e-1f2a3b4c5d6e",
      kind: "guest",
      fresh: false
    })
    const principal: PrincipalId = actor.id
    const grant = (session: typeof BrowserSession.Type): InstallationId | undefined =>
      // @ts-expect-error A guest grant is not an installation.
      session.grant?.id

    assert.strictEqual(principal, actor.id)
    assert.isFalse(Schema.is(Actor)({ id: "visitor", kind: "guest", fresh: false }))
    assert.isDefined(grant)
  })
})
