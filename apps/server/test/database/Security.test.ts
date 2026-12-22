import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { OwnerSession, SessionActor } from "@envoyos/api/Security"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { guests } from "@envoyos/identity/access/Schema"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie } from "@envoyos/identity/Sessions"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { randomUUID } from "node:crypto"

import { ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { Postgres } from "../setup/Postgres.ts"

const api = HttpApi.make("security").add(
  HttpApiGroup.make("owner").add(
    HttpApiEndpoint.get("read", "/owner", { success: Schema.Struct({ id: Schema.String }) })
  ).middleware(OwnerSession)
)

const handlers = HttpApiBuilder.group(api, "owner", (handlers) =>
  handlers.handle("read", () =>
    Effect.gen(function*() {
      const { id } = yield* SessionActor

      return { id }
    })))

layer(Postgres.layer, { timeout: "90 seconds" })("Session middleware", (it) => {
  it.effect("admits the owner and refuses a signed-in guest with Forbidden", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(api).pipe(Layer.provide(handlers), Layer.provide(ownerSession([]))),
        { disableListenLog: true, disableLogger: true }
      ).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(runtime))

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const now = yield* Clock.currentTimeMillis
        const signIn = Effect.fnUntraced(function*(subject: string, kind: "owner" | "guest") {
          const token = randomUUID()
          const [family] = yield* db.insert(families).values({
            subject,
            digest: randomUUID(),
            kind,
            verified: now,
            expires: now + 600000
          }).returning()

          yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

          return { cookie: appCookie("system") + "=" + token }
        })

        const owner = randomUUID()
        const guest = GuestId.make(randomUUID())
        yield* db.insert(guests).values({ id: guest })

        const admitted = yield* client.get("/owner", { headers: yield* signIn(owner, "owner") })
        assert.strictEqual(admitted.status, 200)
        assert.deepStrictEqual(yield* admitted.json, { id: owner })

        const refused = yield* client.get("/owner", { headers: yield* signIn(guest, "guest") })
        assert.strictEqual(refused.status, 403)
        assert.deepStrictEqual(yield* refused.json, { _tag: "Forbidden" })
      }).pipe(Effect.provide(server))
    }))
})
