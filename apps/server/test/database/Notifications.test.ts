import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { invitationAccess, invitationValid } from "@envoyos/identity/access/Invitations"
import { Credentials } from "@envoyos/identity/Credentials"
import { platformWebhook } from "@envoyos/notifications/Bot"
import * as Channels from "@envoyos/notifications/Channels"
import { tick } from "@envoyos/notifications/Dispatcher"
import * as Inbox from "@envoyos/notifications/Inbox"
import { invite, verifyInvite } from "@envoyos/notifications/Invitations"
import { save } from "@envoyos/notifications/Preferences"
import { challenges } from "@envoyos/notifications/Schema"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { deliver } from "@envoyos/notifications/Transport"
import { TelegramConfig } from "@envoyos/telegram/TelegramConfig"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import * as Redacted from "effect/Redacted"
import { TestClock } from "effect/testing"
import { createECDH, randomBytes, randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { Postgres } from "../setup/Postgres.ts"

const secrets = Credentials.layer.pipe(Layer.provide([
  ConfigProvider.layer(ConfigProvider.fromUnknown({ VAULT_FILE: "key" })),
  FileSystem.layerNoop({
    readFileString: () => Effect.succeed(JSON.stringify({
      current: "current",
      keys: { current: secretHex() }
    }))
  })
]))

const origin = "https://os.localhost"

const now = Date.UTC(2026, 9, 31, 23, 50)

const actor = { kind: "owner", id: randomUUID(), fresh: true } as const

const call = (tx: Transaction) => ({ tx, actor, apps: ["alpha"], origin, now, traceId: randomUUID() })

const receiver = Effect.gen(function*() {
  const calls = new Array<string>()
  const mail = new Array<string>()
  const telegram = new Array<string>()
  const push = new Array<string>()
  const keys = createECDH("prime256v1")
  const publicKey = keys.generateKeys().toString("base64url")
  const token = randomBytes(12).toString("hex")

  const server = createServer((request, response) => {
    const bytes = new Array<Buffer>()

    request.on("data", (chunk: Buffer) => bytes.push(chunk))
    request.on("end", () => {
      const body = Buffer.concat(bytes).toString()

      if (request.url === "/setWebhook" || request.url === "/setMyCommands") {
        calls.push(request.url.slice(1))
        response.end(JSON.stringify({ ok: true, result: true }))
        return
      }
      if (request.url === "/api.resend.com" && request.headers.authorization === "Bearer " + token) {
        mail.push(body)
        response.statusCode = body.includes("bounce@example.com") ? 422 : 202
      } else if (request.url === "/api.postmarkapp.com" && request.headers["x-postmark-server-token"] === token) {
        mail.push(body)
      } else if (
        request.url === "/api.twilio.com" &&
        request.headers.authorization === "Basic " + Buffer.from("AC123:" + token).toString("base64")
      ) {
        calls.push(body)
      } else if (request.url === "/api.telegram.org") {
        telegram.push(body)
        response.statusCode = 502
      } else if (request.url === "/fcm.googleapis.com" && request.headers.authorization?.startsWith("vapid ")) {
        push.push(body)
        response.statusCode = 410
      } else response.statusCode = 403

      response.end("{}")
    })
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () =>
      Effect.sync(() => {
        server.closeAllConnections()
        server.close()
      })
  )

  const address = server.address()

  if (!address || typeof address === "string") return yield* Effect.die("No mail receiver port")

  const forward: typeof fetch = (url, init) => {
    const { hostname, pathname } = new URL(String(url))
    const method = pathname.split("/").at(-1)
    const endpoint = hostname === "api.telegram.org" && (method === "setWebhook" || method === "setMyCommands")
      ? method
      : hostname
    return fetch("http://127.0.0.1:" + address.port + "/" + endpoint, init)
  }

  const settings = ConfigProvider.fromUnknown({
    RESEND_API_KEY: token,
    EMAIL_FROM: "owner@example.com",
    TELEGRAM_BOT_TOKEN: "123:" + token,
    VAPID_SUBJECT: "mailto:owner@example.com",
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: keys.getPrivateKey().toString("base64url")
  })

  const services = Layer.mergeAll(
    secrets,
    ConfigProvider.layer(settings),
    Layer.succeed(FetchHttpClient.Fetch, forward)
  )

  return { calls, forward, mail, telegram, push, services, token }
})

const proof = (message: string) => message.match(/\b[0-9]{8}\b/)?.[0] ?? "missing"

layer(Postgres.layer, { timeout: "90 seconds" })("Notification delivery", (it) => {
  it.effect("routes email and verified phone destinations through separate transports", () => Effect.gen(function*() {
    const { forward, token, calls, mail } = yield* receiver
    const provider = ConfigProvider.fromUnknown({
      EMAIL_PROVIDER: "postmark",
      POSTMARK_TOKEN: token,
      EMAIL_FROM: "owner@example.com",
      SMS_PROVIDER: "twilio",
      TWILIO_SID: "AC123",
      TWILIO_TOKEN: token,
      TWILIO_FROM: "+15555550101"
    })
    const sent = yield* Effect.all([
      deliver({ kind: "email", address: "guest@example.com" }, { text: "notice" }, "1"),
      deliver({ kind: "sms", phone: "+15555550102" }, { text: "notice" }, "2")
    ]).pipe(Effect.provideService(FetchHttpClient.Fetch, forward), Effect.provide(ConfigProvider.layer(provider)))
    assert.deepStrictEqual(sent.map((s) => s.outcome), ["accepted", "accepted"])
    assert.include(mail[0], "\"To\":\"guest@example.com\"")
    assert.strictEqual(new URLSearchParams(calls[0]).get("To"), "+15555550102")
  }))
  it.effect("only production registers the authenticated Telegram endpoint", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const db = yield* Database.pipe(Effect.provide(runtime))
    const origin = "https://api.example.com"
    const path = "/integrations/telegram/updates"
    const secret = secretHex()
    for (const environment of ["development", "production"]) {
      const { calls, forward } = yield* receiver
      const routes = platformWebhook(origin).pipe(
        Layer.provide(FetchHttpClient.layer),
        Layer.provide([
          Layer.succeed(Database, db),
          Layer.succeed(FetchHttpClient.Fetch, forward),
          ConfigProvider.layer(ConfigProvider.fromUnknown({
            ENVIRONMENT: environment,
            TELEGRAM_BOT_TOKEN: "123:" + secret,
            TELEGRAM_WEBHOOK_SECRET: secret
          }))
        ])
      )
      const app = HttpRouter.toWebHandler(routes, { disableLogger: true })
      const request = (token: string) =>
        Effect.promise(() =>
          app.handler(
            new Request(origin + path, {
              method: "POST",
              body: "{}",
              headers: { "X-Telegram-Bot-Api-Secret-Token": token }
            })
          )
        )
      yield* Effect.addFinalizer(() => Effect.promise(() => app.dispose()))
      assert.strictEqual((yield* request("wrong")).status, environment === "production" ? 401 : 404)
      if (environment === "production") assert.strictEqual((yield* request(secret)).status, 400)
      assert.sameMembers(calls, environment === "production" ? ["setWebhook", "setMyCommands"] : [])
    }
  }))
  it.effect("rechecks digest eligibility and isolates rejected push and uncertain Telegram sends", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(now)

      const { runtime } = yield* Postgres
      const { mail, telegram, push, services } = yield* receiver

      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = actor.id
        const email = yield* db.transaction((tx) =>
          Channels.register(call(tx), {
            label: "Mail",
            destination: { kind: "email", address: "owner@example.com" }
          }, origin)
        )

        const invite = yield* Pairing.invite(owner).pipe(
          Effect.provideService(TelegramConfig, { token: Redacted.make("1000:test"), username: "test_bot" })
        )
        assert.isNotNull(invite)
        const code = new URL(invite!.url).searchParams.get("start")!
        const sender = { chatId: "12345", telegramUserId: "12345", name: null }
        assert.strictEqual(yield* Pairing.redeem(code, sender), "linked")
        assert.strictEqual(yield* Pairing.redeem(code, sender), "refused")
        const device = yield* db.transaction((tx) =>
          Channels.register(call(tx), {
            label: "Browser",
            destination: {
              kind: "push",
              device: "phone",
              endpoint: "https://fcm.googleapis.com/fcm/send/test",
              keys: {
                p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
                auth: randomBytes(16).toString("base64url")
              }
            }
          }, origin)
        )

        assert.deepEqual(yield* db.transaction((tx) => Channels.verify(call(tx), email.id, proof(mail[0]))), {
          verified: true
        })

        const rule = {
          timezone: "UTC",
          channels: ["email", "telegram", "push"],
          urgentBypass: false,
          quiet: { start: 1320, end: 60 },
          digest: { minute: 60 }
        } as const

        yield* db.transaction((tx) => save(tx, owner, { app: "*", category: "*", rule }))

        const message = {
          app: "alpha",
          category: "test",
          title: "Private",
          summary: "No details leave",
          group: "failures",
          urgency: "normal"
        } as const

        const one = yield* db.transaction((tx) => Inbox.send(tx, owner, { ...message, dedupe: "one" }))

        assert.deepEqual(yield* db.transaction((tx) => Inbox.send(tx, owner, { ...message, dedupe: "one" })), one)

        yield* db.transaction((tx) => Inbox.send(tx, owner, { ...message, dedupe: "two" }))
        yield* db.transaction((tx) => Inbox.send(tx, owner, { ...message, dedupe: "three", category: "mute" }))

        assert.strictEqual((yield* Inbox.unread(owner)).count, 2)
        assert.strictEqual((yield* Inbox.list(owner, { category: "test" }))[0].count, 2)

        yield* tick

        assert.lengthOf(mail, 1)

        yield* db.transaction((tx) =>
          save(tx, owner, { app: "alpha", category: "mute", rule: { ...rule, channels: [] } })
        )

        yield* TestClock.adjust("71 minutes")
        yield* Effect.all([tick, tick], { concurrency: 2 })

        assert.lengthOf(mail, 2)
        assert.include(mail[1], "2 new EnvoyOS notifications")
        assert.notInclude(mail[1], "Private")
        assert.lengthOf(telegram, 1)
        assert.lengthOf(push, 1)
        assert.notInclude(push[0], "notifications")
        assert.isNotNull((yield* Channels.list(owner)).find((row) => row.id === device.id)?.disabled)

        const { history } = yield* Inbox.inspect(owner, one.id)

        assert.sameMembers(history.map((item) => item.state), [
          "accepted",
          "accepted",
          "rejected",
          "rejected",
          "unknown",
          "unknown"
        ])

        assert.strictEqual((yield* Inbox.unread(owner)).count, 2)

        assert.strictEqual((yield* db.transaction((tx) => Inbox.markRead(tx, owner, one.id))).count, 1)
        assert.strictEqual((yield* db.transaction((tx) => Inbox.markRead(tx, owner, one.id))).count, 0)
        assert.strictEqual((yield* db.transaction((tx) => Inbox.markRead(tx, owner))).count, 1)

        // The second 01:15 in New York is still inside the quiet window.
        yield* TestClock.setTime(Date.parse("2026-11-01T06:15Z"))
        yield* db.transaction((tx) => save(tx, owner, {
          app: "*",
          category: "*",
          rule: {
            channels: ["email"],
            timezone: "America/New_York",
            urgentBypass: false,
            quiet: { start: 0, end: 90 }
          }
        }))

        const repeated = yield* Inbox.test(owner)
        const scheduled = yield* Inbox.inspect(owner, repeated.id)

        assert.strictEqual(scheduled.history[0].due, Date.parse("2026-11-01T06:30Z"))
      }).pipe(Effect.provide([services, runtime]))
    }))

  it.effect("requires mailbox control even with a forwarded link and invalidates old codes on resend", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { mail, services } = yield* receiver

      yield* Effect.gen(function*() {
        const db = yield* Database
        const request = {
          email: "reader@example.com",
          app: "alpha",
          role: "reader",
          label: "Reader",
          days: 1,
          redeemHours: 1
        }

        const rejected = yield* db.transaction((tx) => invite(call(tx), { ...request, email: "bounce@example.com" }))

        assert.strictEqual(rejected.delivery, "rejected")

        const invitation = yield* db.transaction((tx) => invite(call(tx), request))
        const link = mail[1].match(/\/auth#invite=([\w-]{43})/)?.[1] ?? ""

        assert.lengthOf(link, 43)
        assert.isFalse(yield* db.transaction((tx) => invitationValid(call(tx), sha256Base64Url(link))))

        const verify = (secret?: string) =>
          db.transaction((tx) =>
            verifyInvite({ ...call(tx), actor: undefined, now: now + (secret ? 62000 : 0) }, { link, code: secret })
          )

        yield* db.transaction((tx) => verifyInvite({ ...call(tx), actor: undefined }, { link }))

        const first = proof(mail[2])

        yield* db.transaction((tx) => verifyInvite({ ...call(tx), actor: undefined, now: now + 61000 }, { link }))

        assert.deepEqual(yield* verify(first), { verified: false })

        const result = yield* verify(proof(mail[3]))

        if (!("invitation" in result) || !result.invitation) return yield* Effect.die("Missing enrollment token")

        assert.isTrue(yield* db.transaction((tx) => invitationValid(call(tx), sha256Base64Url(result.invitation))))
        assert.isTrue(yield* Effect.isFailure(verify(proof(mail[3]))))

        yield* db.transaction((tx) => invitationAccess(call(tx), "cancel", { id: invitation.id }))

        assert.isFalse(yield* db.transaction((tx) => invitationValid(call(tx), sha256Base64Url(result.invitation))))

        const revoked = yield* db.transaction((tx) => invite(call(tx), request))
        const revokedLink = mail[4].match(/#invite=([\w-]{43})/)?.[1] ?? ""

        yield* db.transaction((tx) => invitationAccess(call(tx), "cancel", { id: revoked.id }))

        assert.isTrue(yield* Effect.isFailure(db.transaction((tx) => verifyInvite(call(tx), { link: revokedLink }))))
        assert.lengthOf(mail, 5)

        yield* TestClock.setTime(now + 3600000)
        yield* tick

        const pending = yield* db.select({ link: challenges.link, code: challenges.code }).from(challenges)

        assert.isTrue(pending.every((item) => item.link === null && item.code === null))
      }).pipe(Effect.provide([services, runtime]))
    }))
})
