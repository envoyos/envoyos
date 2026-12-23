import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof as csrfProof } from "@envoyos/identity/Sessions"
import * as Channels from "@envoyos/notifications/Channels"
import { invite, verifyInvite } from "@envoyos/notifications/Invitations"
import { NotificationsConfig } from "@envoyos/notifications/NotificationsConfig"
import { deliver } from "@envoyos/notifications/Transport"
import { expectFailure } from "@envoyos/testing/Failures"
import { sql } from "drizzle-orm"
import { ConfigProvider, Effect, Fiber, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { createECDH, randomBytes, randomUUID } from "node:crypto"

import { notifications, pushRegistration } from "../../src/modules/notifications/Http.ts"
import { publicAccess } from "../../src/platform/http/Security.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { call, now, origin } from "../fixtures/NotificationOwner.ts"
import { receiver } from "../fixtures/NotificationReceiver.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

// Home's own registration routes and the channel list, behind the owner's system session. `settings` replaces the
// receiver's notification settings.
const homeServer = Effect.fnUntraced(function*(settings?: Record<string, unknown>) {
  const { runtime } = yield* Postgres
  const { services } = yield* receiver
  const config = settings
    ? NotificationsConfig.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))))
    : Layer.empty
  const push = pushRegistration([], "system")
  const owner = notifications([])

  return HttpRouter.serve(
    HttpApiBuilder.layer(HttpApi.make("workspace").add(push.group).add(owner.group)).pipe(
      Layer.provide([push.layer, owner.layer]),
      Layer.provide([ownerSession([]), freshSignIn, publicAccess])
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provide(Layer.provideMerge(config, services)),
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(runtime)
  )
})

// A fresh owner signed in to Home on the test server, as the headers Home's requests carry.
const homeSession = Effect.gen(function*() {
  const db = yield* Database
  const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
  const token = randomUUID()
  const [family] = yield* db.insert(families).values({
    subject: randomUUID(),
    digest: randomUUID(),
    kind: "owner",
    verified: now,
    expires: now + 600000
  }).returning()
  yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

  return {
    host,
    origin: "https://home.example.test",
    cookie: appCookie("system") + "=" + token,
    "x-csrf": csrfProof(token, "system")
  }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Notification channels", (it) => {
  it.effect("registers this Home device for push as a verified channel under Home's origin", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(now)

      yield* Effect.gen(function*() {
        const client = yield* HttpClient.HttpClient
        const headers = yield* homeSession
        const key = yield* client.execute(HttpClientRequest.get("/system/notifications/push-key", { headers }))
        const registered = yield* client.execute(
          HttpClientRequest.post("/system/notifications/push", { headers }).pipe(
            HttpClientRequest.bodyJsonUnsafe({
              label: "Home on this Mac",
              destination: {
                kind: "push",
                device: "home-device-1",
                endpoint: "https://fcm.googleapis.com/fcm/send/device-1",
                keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) }
              }
            })
          )
        )
        const listed = yield* client.execute(HttpClientRequest.get("/system/notifications/channels", { headers }))
        const configured = yield* client.execute(HttpClientRequest.get("/system/notifications/configured", { headers }))

        // The receiver sets up Resend email, Telegram and web push, and no SMS provider.
        assert.deepStrictEqual(yield* configured.json, { email: true, sms: false, push: true, telegram: true })
        // The receiver's VAPID public key: an uncompressed P-256 point in base64url.
        assert.match(JSON.stringify(yield* key.json), /^\{"publicKey":"[A-Za-z0-9_-]{87}"\}$/)
        assert.containsSubset(yield* registered.json, { verification: "verified" })
        assert.containsSubset(yield* listed.json, [{
          label: "Home on this Mac",
          kind: "push",
          origin: "https://home.example.test",
          device: "home-device-1",
          verified: now,
          disabled: null
        }])
      }).pipe(Effect.provide(yield* homeServer()))
    }).pipe(Effect.scoped))

  it.effect("moves a push channel to the browser's new subscription on proof of the old one", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(now)

      yield* Effect.gen(function*() {
        const client = yield* HttpClient.HttpClient
        const headers = yield* homeSession
        const keys = () => ({
          p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
          auth: randomBytes(16).toString("base64url")
        })
        const old = { endpoint: "https://fcm.googleapis.com/fcm/send/old", keys: keys() }
        const next = { endpoint: "https://fcm.googleapis.com/fcm/send/next", keys: keys() }
        const device = "home-device-" + randomUUID()

        const registered = yield* client.execute(
          HttpClientRequest.post("/system/notifications/push", { headers }).pipe(
            HttpClientRequest.bodyJsonUnsafe({ label: "Home", destination: { kind: "push", device, ...old } })
          )
        )
        const { id } = (yield* registered.json) as { readonly id: string }

        // The service worker holds no session, so the renewal carries only the host and origin.
        const renew = (previous: typeof old, subscription: typeof old) =>
          client.execute(
            HttpClientRequest.post("/system/notifications/push/renew", {
              headers: { host: headers.host, origin: headers.origin }
            }).pipe(
              HttpClientRequest.bodyJsonUnsafe({
                device,
                previous: { endpoint: previous.endpoint, auth: previous.keys.auth },
                subscription
              })
            )
          )

        const forged = yield* renew({ ...old, keys: keys() }, next)
        const renewed = yield* renew(old, next)
        const replayed = yield* renew(old, next)
        const again = yield* renew(next, next)
        const listed = yield* client.execute(HttpClientRequest.get("/system/notifications/channels", { headers }))

        assert.strictEqual(forged.status, 404)
        assert.deepStrictEqual(yield* renewed.json, { id })
        assert.strictEqual(replayed.status, 404)
        assert.strictEqual(again.status, 200)
        assert.containsSubset(yield* listed.json, [{ id, device, disabled: null }])
      }).pipe(Effect.provide(yield* homeServer()))
    }).pipe(Effect.scoped))

  it.effect("offers Home no push key while the server lacks the keys to sign a push", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(now)

      yield* Effect.gen(function*() {
        const client = yield* HttpClient.HttpClient
        const headers = yield* homeSession
        const key = yield* client.execute(HttpClientRequest.get("/system/notifications/push-key", { headers }))

        assert.strictEqual(key.status, 503)
      }).pipe(Effect.provide(yield* homeServer({ VAPID_PUBLIC_KEY: "public-key" })))
    }).pipe(Effect.scoped))

  it.effect("routes email and verified phone destinations through separate transports", () =>
    Effect.gen(function*() {
      const { forward, token, calls, mail } = yield* receiver
      const provider = {
        EMAIL_PROVIDER: "postmark",
        POSTMARK_TOKEN: token,
        EMAIL_FROM: "owner@example.com",
        SMS_PROVIDER: "twilio",
        TWILIO_SID: "AC123",
        TWILIO_TOKEN: token,
        TWILIO_FROM: "+15555550101"
      }
      const sent = yield* Effect.all([
        deliver({ kind: "email", address: "guest@example.com" }, { text: "notice" }, "1"),
        deliver({ kind: "sms", phone: "+15555550102" }, { text: "notice" }, "2")
      ]).pipe(Effect.provideService(FetchHttpClient.Fetch, forward), Effect.provide(configured(provider)))
      assert.deepStrictEqual(sent.map((s) => s.outcome), ["accepted", "accepted"])
      const disabled = yield* deliver({ kind: "email", address: "guest@example.com" }, { text: "notice" }, "3").pipe(
        Effect.provideService(FetchHttpClient.Fetch, forward),
        Effect.provide(configured({
          EMAIL_PROVIDER: "off",
          EMAIL_FROM: "owner@example.com",
          RESEND_API_KEY: token
        }))
      )
      assert.strictEqual(disabled.outcome, "failed")
      assert.lengthOf(mail, 1)
      assert.include(mail[0], "\"To\":\"guest@example.com\"")
      assert.strictEqual(new URLSearchParams(calls[0]).get("To"), "+15555550102")
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("gives an urgent push a day to reach an offline device and wakes it, and others an hour", () =>
    Effect.gen(function*() {
      const { pushHeaders, services } = yield* receiver
      const device = {
        kind: "push",
        device: "phone",
        endpoint: "https://fcm.googleapis.com/fcm/send/device-1",
        keys: {
          p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
          auth: randomBytes(16).toString("base64url")
        }
      } as const

      yield* deliver(device, { text: "notice", urgency: "urgent" }, "1").pipe(Effect.provide(services))
      yield* deliver(device, { text: "notice", urgency: "normal" }, "2").pipe(Effect.provide(services))

      assert.deepStrictEqual(pushHeaders, [{ ttl: "86400", urgency: "high" }, { ttl: "3600", urgency: "normal" }])
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("sends verification messages only after their records commit and frees the slot after a refusal", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { forward, mail, services } = yield* receiver

      yield* Effect.gen(function*() {
        const db = yield* Database
        const registered = (tx: Transaction, address: string) =>
          Channels.register({ label: "Mail", destination: { kind: "email", address } }, origin).pipe(
            asRequest(call(tx))
          )

        yield* db.transaction((tx) =>
          registered(tx, "rolled-back@example.com").pipe(Effect.andThen(Effect.fail({ _tag: "RolledBack" } as const)))
        ).pipe(expectFailure({ _tag: "RolledBack" }))

        assert.lengthOf(mail, 0)

        let reached = () => {}
        let release = () => {}
        const arrived = new Promise<void>((resolve) => {
          reached = resolve
        })
        const held = new Promise<void>((resolve) => {
          release = resolve
        })
        const gated: typeof fetch = (url, init) => {
          reached()
          return held.then(() => forward(url, init))
        }

        const sending = yield* db.transaction((tx) => registered(tx, "slow@example.com")).pipe(
          Effect.flatten,
          Effect.provideService(FetchHttpClient.Fetch, gated),
          Effect.forkChild
        )
        yield* Effect.promise(() => arrived)
        const idle = yield* db.select({ count: sql<number>`count(*)::int` }).from(sql`pg_stat_activity`).where(
          sql`datname = current_database() and state like 'idle in transaction%'`
        )
        release()

        assert.deepStrictEqual(idle, [{ count: 0 }])
        assert.strictEqual((yield* Fiber.join(sending)).verification, "accepted")

        const bounced = yield* db.transaction((tx) =>
          invite({
            email: "bounce@example.com",
            app: "alpha",
            role: "reader",
            label: "Reader",
            days: 1,
            redeemHours: 1
          }).pipe(asRequest(call(tx)))
        ).pipe(Effect.flatten)
        const link = mail.at(-1)?.match(/\/auth#invite=([\w-]{43})/)?.[1] ?? ""
        const ask = db.transaction((tx) => verifyInvite({ link }).pipe(asRequest({ ...call(tx), actor: undefined })))
          .pipe(
            Effect.flatten
          )

        assert.strictEqual(bounced.delivery, "rejected")
        assert.deepStrictEqual(yield* ask, { delivery: "rejected" })
        assert.deepStrictEqual(yield* ask, { delivery: "rejected" })
      }).pipe(Effect.provide([runtime, services]))
    }))
})
