/**
 * Tests that owner routes and relayed webhooks are refused before their handlers run.
 */
import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { FreshSignIn, OwnerSession, SessionActor, SignedRelay } from "@envoyos/api/Security"
import { Database } from "@envoyos/database/Database"
import { ConfigProvider, Effect, Layer, Schema } from "effect"
import { HttpBody, HttpClient, HttpRouter } from "effect/http"
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import * as BrowserSession from "../../src/modules/identity/Middleware.ts"
import { signedRelay } from "../../src/platform/http/security/Relay.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"

const ok = Schema.Struct({ ok: Schema.Boolean })

const api = HttpApi.make("security").add(
  HttpApiGroup.make("owner").add(
    HttpApiEndpoint.get("read", "/owner", { success: ok }),
    HttpApiEndpoint.post("change", "/owner/change", { success: ok }).middleware(FreshSignIn)
  ).middleware(OwnerSession),
  HttpApiGroup.make("relay").add(HttpApiEndpoint.post("receive", "/relay", { success: ok })).middleware(SignedRelay)
)

const serve = <E>(owner: Layer.Layer<OwnerSession, E>) => {
  const ran: Array<string> = []
  const handlers = Layer.mergeAll(
    HttpApiBuilder.group(api, "owner", (handlers) =>
      handlers
        .handle("read", () => Effect.sync(() => ran.push("read")).pipe(Effect.as({ ok: true })))
        .handle("change", () => Effect.sync(() => ran.push("change")).pipe(Effect.as({ ok: true })))),
    HttpApiBuilder.group(
      api,
      "relay",
      (handlers) =>
        handlers.handleRaw("receive", ({ request }) =>
          request.arrayBuffer.pipe(
            Effect.orDie,
            Effect.andThen(Effect.sync(() => ran.push("receive"))),
            Effect.as({ ok: true })
          ))
    )
  )
  const server = HttpRouter.serve(
    HttpApiBuilder.layer(api).pipe(Layer.provide(handlers), Layer.provide([owner, freshSignIn, signedRelay])),
    { disableListenLog: true, disableLogger: true }
  ).pipe(Layer.provideMerge(NodeHttpServer.layerTest))

  return { ran, server }
}

// Building the session layer never connects, and a request without a cookie fails before any query.
const unusedDatabase = Database.layer.pipe(
  Layer.provide([
    NodeServices.layer,
    ConfigProvider.layer(ConfigProvider.fromUnknown({ DATABASE_URL: "postgres://unused@localhost:1/unused" }))
  ])
)

it.effect("refuses an owner route without a session cookie as Unauthorized", () => {
  const { ran, server } = serve(ownerSession([]).pipe(Layer.provide([unusedDatabase, BrowserSession.layer])))

  return Effect.gen(function*() {
    const response = yield* (yield* HttpClient.HttpClient).get("/owner")

    assert.strictEqual(response.status, 401)
    assert.deepStrictEqual(yield* response.json, { _tag: "Unauthorized" })
    assert.isEmpty(ran)
  }).pipe(Effect.provide(server))
})

// An owner session whose last verification is not recent, so no database is needed.
const stale = Layer.succeed(
  OwnerSession,
  (httpEffect) =>
    Effect.provideService(httpEffect, SessionActor, { id: "owner", kind: "owner", fresh: false, csrf: "proof" })
)

it.effect("refuses an owner who is not fresh before the handler runs", () => {
  const { ran, server } = serve(stale)

  return Effect.gen(function*() {
    const client = yield* HttpClient.HttpClient
    const refused = yield* client.post("/owner/change")

    assert.strictEqual(refused.status, 403)
    assert.deepStrictEqual(yield* refused.json, { _tag: "FreshSignInRequired" })
    assert.strictEqual((yield* client.get("/owner")).status, 200)
    assert.deepStrictEqual(ran, ["read"])
  }).pipe(Effect.provide(server))
})

it.effect("refuses a relayed webhook that carries a cookie without reading its body", () => {
  const { ran, server } = serve(stale)

  return Effect.gen(function*() {
    const client = yield* HttpClient.HttpClient
    const body = HttpBody.text("{}", "application/json")
    const refused = yield* client.post("/relay", { body, headers: { cookie: "__Host-system=token" } })

    assert.strictEqual(refused.status, 403)
    assert.deepStrictEqual(yield* refused.json, { _tag: "Forbidden" })
    assert.isEmpty(ran)
    assert.strictEqual((yield* client.post("/relay", { body })).status, 200)
    assert.deepStrictEqual(ran, ["receive"])
  }).pipe(Effect.provide(server))
})
