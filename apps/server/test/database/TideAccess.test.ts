import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import { devices } from "@envoyos/identity/access/Schema"
import { digest, secret } from "@envoyos/identity/Contract"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { TideApi } from "@envoyos/tide-domain/Api"
import { AppConfig } from "@envoyos/tide-server/config/AppConfig"
import { Accounts } from "@envoyos/tide-server/modules/accounts/Accounts"
import { AuditLog } from "@envoyos/tide-server/modules/audit/AuditLog"
import { AuthenticationLive, LiveCredentialsLive } from "@envoyos/tide-server/modules/auth/Authentication"
import { SessionHandlers } from "@envoyos/tide-server/modules/auth/http"
import { Devices } from "@envoyos/tide-server/modules/devices/Devices"
import { DevicesHandlers, PairingHandlers } from "@envoyos/tide-server/modules/devices/http"
import { LiveEvents } from "@envoyos/tide-server/modules/events/LiveEvents"
import { Users } from "@envoyos/tide-server/modules/users/Users"
import { Database as TideDatabase } from "@envoyos/tide-server/platform/db/Database"
import { Callers } from "@envoyos/tide-server/platform/http/Caller"
import { ContractCheckLive, MalformedIdsLive } from "@envoyos/tide-server/platform/http/Contract"
import { Idempotency, IdempotencyMiddleware } from "@envoyos/tide-server/platform/http/Idempotency"
import { RateLimiterLive, RateLimitMiddleware } from "@envoyos/tide-server/platform/ratelimit/RateLimits"
import { ObjectStorage } from "@envoyos/tide-server/platform/storage/ObjectStorage"
import { eq } from "drizzle-orm"
import { Clock, Effect, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { tideAccess } from "../../src/modules/tide/Access.ts"
import { domain } from "../fixtures/Applications.ts"
import { Postgres } from "../setup/Postgres.ts"

const host = "api." + domain
const origin = "https://tide." + domain
const api = HttpApi.make("tide").add(TideApi.groups.session).add(TideApi.groups.devices).add(TideApi.groups.pairing)

const read = <A>(response: HttpServerResponse.HttpServerResponse, schema: Schema.Decoder<A>) =>
  Effect.tryPromise(() => HttpServerResponse.toWeb(response).json()).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(schema))
  )

const setup = Effect.gen(function*() {
  const config = yield* serverConfig
  const routes = HttpApiBuilder.layer(api).pipe(
    Layer.provide(Layer.mergeAll(SessionHandlers, DevicesHandlers, PairingHandlers)),
    Layer.provide(IdempotencyMiddleware),
    Layer.provide(RateLimitMiddleware),
    Layer.provide([NodeHttpServer.layerHttpServices, Idempotency.layer, RateLimiterLive]),
    Layer.provide([ContractCheckLive, MalformedIdsLive, AuthenticationLive, Callers.layer]),
    Layer.provide(LiveCredentialsLive),
    Layer.provide([Accounts.layer, Devices.layer, Users.layer]),
    Layer.provide([AuditLog.layer, LiveEvents.layer, Layer.mock(ObjectStorage, {}), tideAccess(config)]),
    Layer.provide([TideDatabase.layer, AppConfig.layer(origin, "https://mcp.os.localhost/mcp")])
  )
  const handle = yield* HttpRouter.toHttpEffect(routes)
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const token = secret()
  const owner = randomUUID()
  const family = randomUUID()

  yield* db.insert(families).values({
    id: family,
    digest: digest(secret()),
    kind: "owner",
    subject: owner,
    verified: now,
    expires: now + 86_400_000
  })
  yield* db.insert(sessions).values({ digest: digest(token), family, app: "tide", host })

  const headers = { cookie: appCookie("tide") + "=" + token, origin, "x-csrf": proof(token, "tide") }
  const request = (path: string, credentials: Record<string, string>, body?: object, method = body ? "POST" : "GET") =>
    handle.pipe(
      Effect.provideService(
        HttpServerRequest.HttpServerRequest,
        HttpServerRequest.fromWeb(new Request(
          "https://" + host + "/tide/" + path,
          {
            headers: { host, "content-type": "application/json", ...credentials },
            method,
            ...(body ? { body: JSON.stringify(body) } : {})
          }
        ))
      ),
      Effect.withSpan("Tide.request")
    )

  return { headers, owner, request }
})

const extension = { name: "Browser", scopes: ["ingest", "read", "ask"] }

layer(Postgres.layer, { timeout: "90 seconds" })("Tide access", (it) => {
  it.effect("requires an owner session, matching origin, CSRF and recent verification before delegating", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { headers, request } = yield* setup
        const pair = (auth: Record<string, string>) => request("devices/pairings", auth, extension)

        assert.strictEqual((yield* request("auth/session", headers)).status, 200)
        assert.strictEqual((yield* request("auth/session", {})).status, 401)
        const otherApp = { ...headers, origin: "https://console." + domain }
        assert.strictEqual((yield* request("auth/session", otherApp)).status, 401)
        assert.strictEqual((yield* request("auth/session", { ...headers, host: "tide." + domain })).status, 401)
        assert.strictEqual((yield* pair({ ...headers, "x-csrf": "" })).status, 401)
        assert.strictEqual((yield* pair(otherApp)).status, 401)
        assert.strictEqual(
          (yield* request("devices/pairings", headers, { ...extension, scopes: ["admin"] })).status,
          403
        )
        assert.strictEqual((yield* pair(headers)).status, 200)

        yield* TestClock.adjust("5 minutes")
        assert.strictEqual((yield* pair(headers)).status, 403)
        yield* TestClock.adjust("1 day")
        assert.strictEqual((yield* request("auth/session", headers)).status, 401)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("protects device updates and revocation with CSRF and expires a bearer after 30 days", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { headers, request } = yield* setup
        const missing = { cookie: headers.cookie, origin }
        const result = yield* request("devices", headers, { name: "Reader", scopes: ["read"] })
        const { device, token } = yield* read(
          result,
          Schema.Struct({
            device: Schema.Struct({ id: Schema.String, expiresAt: Schema.String }),
            token: Schema.String
          })
        )
        assert.strictEqual(Date.parse(device.expiresAt), (yield* Clock.currentTimeMillis) + 30 * 86_400_000)
        const path = "devices/" + device.id
        const bearer = { authorization: "Bearer " + token }

        assert.strictEqual((yield* request(path, missing, { name: "Changed" }, "PATCH")).status, 401)
        assert.strictEqual((yield* request(path, missing, undefined, "DELETE")).status, 401)
        assert.strictEqual((yield* request(path, headers, { name: "Changed" }, "PATCH")).status, 200)
        assert.strictEqual((yield* request("devices/me", bearer)).status, 200)

        const db = yield* Database
        const now = yield* Clock.currentTimeMillis
        const [grant] = yield* db.update(devices).set({ expires: now })
          .where(eq(devices.tokenDigest, digest(token))).returning({ id: devices.id })
        assert.isDefined(grant)
        assert.strictEqual((yield* request("devices/me", bearer)).status, 401)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("redeems one pairing code once and honors central revocation on the next request", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { headers, owner, request } = yield* setup
        const db = yield* Database
        const pairing = yield* request("devices/pairings", headers, extension)
        const code = yield* read(pairing, Schema.Struct({ code: Schema.String }))
        const replay = { "idempotency-key": randomUUID() }
        const redeem = () => request("devices/pair", replay, code)
        const paired = yield* redeem()
        const { token } = yield* read(paired, Schema.Struct({ token: Schema.String }))
        const bearer = { authorization: "Bearer " + token }

        assert.strictEqual((yield* redeem()).status, 404)
        assert.strictEqual((yield* request("devices/me", bearer)).status, 200)
        assert.strictEqual((yield* request("devices/me", { ...bearer, ...headers })).status, 401)
        assert.strictEqual((yield* request("devices/pairings", bearer, extension)).status, 403)

        const [grant] = yield* db.select().from(devices).where(eq(devices.owner, owner))
        assert.isDefined(grant)
        const now = yield* Clock.currentTimeMillis
        yield* db.transaction((tx) =>
          deviceAccess(
            {
              tx,
              actor: { id: owner, kind: "owner", fresh: true },
              apps: ["tide"],
              origin,
              now,
              traceId: randomUUID()
            },
            "revoke",
            { id: grant.id }
          )
        )

        assert.strictEqual((yield* request("devices/me", bearer)).status, 401)

        const attempts = yield* Effect.all(Array.from({ length: 9 }, redeem))
        assert.strictEqual(attempts[8]?.status, 429)
      }).pipe(Effect.provide(runtime))
    }))
})
