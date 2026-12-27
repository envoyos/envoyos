import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { OwnerSession, SessionActor } from "@envoyos/api/Security"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { guests } from "@envoyos/identity/access/Schema"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, resolve } from "@envoyos/identity/Sessions"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { Clock, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { asRequest } from "../fixtures/Request.ts"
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

  it.effect("renews an owner session with use, at most once a day, and never a guest's or a revoked one", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const token = randomUUID()
        const day = 86_400_000
        const visit = Effect.gen(function*() {
          const now = yield* Clock.currentTimeMillis

          return yield* db.transaction((tx) =>
            resolve(token).pipe(asRequest({ tx, now, origin: "https://os.localhost", traceId: "renew", apps: [] }))
          )
        })
        const start = Effect.fnUntraced(function*(kind: "owner" | "guest", subject: string, days: number) {
          const now = yield* Clock.currentTimeMillis
          yield* db.delete(families).where(eq(families.digest, sha256Base64Url(token)))
          yield* db.insert(families).values({
            subject,
            digest: sha256Base64Url(token),
            kind,
            verified: now,
            expires: now + days * day
          })
        })

        yield* TestClock.setTime(0)
        yield* start("owner", randomUUID(), 90)
        yield* TestClock.adjust("23 hours")
        assert.strictEqual((yield* visit)?.expires, 90 * day)
        yield* TestClock.adjust("2 hours")
        assert.strictEqual((yield* visit)?.expires, 90 * day + 25 * 3_600_000)
        yield* TestClock.adjust("89 days")
        assert.isDefined(yield* visit)

        yield* db.delete(families).where(eq(families.digest, sha256Base64Url(token)))
        assert.isUndefined(yield* visit)

        const guest = GuestId.make(randomUUID())
        yield* db.insert(guests).values({ id: guest })
        yield* start("guest", guest, 7)
        yield* TestClock.adjust("6 days")
        assert.isDefined(yield* visit)
        yield* TestClock.adjust("2 days")
        assert.isUndefined(yield* visit)
      }).pipe(Effect.provide(runtime))
    }))
})
