import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { outbox } from "@envoyos/events/Schema"
import { invitationAccess, invitationValid } from "@envoyos/identity/access/Invitations"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof as csrfProof } from "@envoyos/identity/Sessions"
import { digest, overview } from "@envoyos/notifications/Bot"
import * as Channels from "@envoyos/notifications/Channels"
import { tick } from "@envoyos/notifications/Dispatcher"
import * as Inbox from "@envoyos/notifications/Inbox"
import { invite, verifyInvite } from "@envoyos/notifications/Invitations"
import { save } from "@envoyos/notifications/Preferences"
import { challenges, deliveries } from "@envoyos/notifications/Schema"
import { readPhoto } from "@envoyos/notifications/telegram/Photo"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { verifyBot } from "@envoyos/notifications/telegram/Verification"
import { linkStatus, route } from "@envoyos/notifications/TelegramCommands"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { deliver } from "@envoyos/notifications/Transport"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { Command } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { exchange } from "@envoyos/workflows/Leases"
import { runs } from "@envoyos/workflows/Schema"
import { and, eq, inArray, sql } from "drizzle-orm"
import { ConfigProvider, Deferred, Effect, Fiber, FileSystem, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import * as Redacted from "effect/Redacted"
import { TestClock } from "effect/testing"
import { createECDH, randomBytes, randomUUID } from "node:crypto"

import { notifications } from "../../src/modules/notifications/Http.ts"
import { notify } from "../../src/modules/notifications/Installed.ts"
import { recordRecovery } from "../../src/modules/recovery/Alerts.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { receiver, webhook } from "../fixtures/NotificationReceiver.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { botApp } from "../fixtures/Telegram.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

const origin = "https://os.localhost"

const now = Date.UTC(2026, 9, 31, 23, 50)

const telegramOwner = OwnerId.make(randomUUID())
const actor = { kind: "owner", id: OwnerId.make(randomUUID()), fresh: true } as const

const call = (tx: Transaction) => ({ tx, actor, apps: ["alpha"], origin, now, traceId: randomUUID() })

const proof = (message: string) => message.match(/\b[0-9]{8}\b/)?.[0] ?? "missing"

layer(Postgres.layer, { timeout: "90 seconds" })("Notification delivery", (it) => {
  it.effect("pages 60 inbox items as 50 and 10 by cursor", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const message = { app: "alpha", category: "paging", summary: "Paged", urgency: "normal" } as const

        yield* db.insert(owner).values({ id: telegramOwner }).onConflictDoNothing()
        for (let index = 0; index < 60; index++) {
          yield* db.transaction((tx) =>
            Inbox.send(tx, telegramOwner, { ...message, title: "Item " + index, dedupe: "paging-" + index })
          )
        }

        const first = yield* Inbox.page(telegramOwner, { category: "paging" })
        const second = yield* Inbox.page(telegramOwner, { category: "paging", before: first.next! })

        assert.lengthOf(first.items, 50)
        assert.isNotNull(first.next)
        assert.lengthOf(second.items, 10)
        assert.isNull(second.next)
        assert.strictEqual(new Set([...first.items, ...second.items].map((item) => item.id)).size, 60)
      }).pipe(Effect.provide(runtime))
    }))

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
  it.effect("verifies the current Telegram callback and intended private chat without sending a message", () =>
    Effect.gen(function*() {
      const chat = { chatId: "617", telegramUserId: "617" }
      const check = (url: string, id: number, refused = false) =>
        verifyBot(origin, chat).pipe(
          Effect.provideService(TelegramConfig, {
            token: Redacted.make("123:test"),
            username: "test_bot",
            environment: "production",
            webhookSecret: undefined
          }),
          Effect.provideService(FetchHttpClient.Fetch, async (target) => {
            if (refused) return new Response("{}", { status: 401 })
            const method = String(target).split("/").at(-1)
            const result = method === "getMe"
              ? { id: 123, username: "test_bot", is_bot: true }
              : method === "getWebhookInfo"
              ? { url }
              : { id, type: "private" }
            return Response.json({ ok: true, result })
          }),
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ENVIRONMENT: "production" })))
        )
      const url = origin + "/integrations/telegram/updates"
      assert.strictEqual(yield* check(url, 617), "ready")
      assert.strictEqual(yield* check(url, 617, true), "unavailable")
      assert.strictEqual(yield* check(url + "-old", 617), "callback")
      assert.strictEqual(yield* check(url, 618), "chat")
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("only production registers the authenticated Telegram endpoint", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const db = yield* Database.pipe(Effect.provide(runtime))
    const secret = secretHex()
    for (const environment of ["development", "production"]) {
      const { calls, forward } = yield* receiver
      const menu = yield* Deferred.make<void>()
      const request = yield* webhook(
        db,
        async (url, init) => {
          const response = await forward(url, init)
          if (String(url).endsWith("/setMyCommands")) Deferred.doneUnsafe(menu, Effect.void)
          return response
        },
        environment,
        secret
      )
      assert.strictEqual((yield* request("wrong")).status, environment === "production" ? 401 : 404)
      if (environment === "production") {
        assert.strictEqual((yield* request(secret)).status, 400)
        yield* Deferred.await(menu)
      }
      assert.sameMembers(calls, environment === "production" ? ["setWebhook", "setMyCommands"] : [])
    }
  }))
  it.effect("keeps the authenticated route available while Telegram registration is offline", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const db = yield* Database.pipe(Effect.provide(runtime))
      const secret = secretHex()
      const attempted = yield* Deferred.make<void>()
      const request = yield* webhook(
        db,
        async () => {
          Deferred.doneUnsafe(attempted, Effect.void)
          return new Response(null, { status: 503 })
        },
        "production",
        secret
      )
      assert.strictEqual((yield* request("wrong")).status, 401)
      yield* Deferred.await(attempted)
      assert.strictEqual((yield* request(secret)).status, 400)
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
          Channels.register({
            label: "Mail",
            destination: { kind: "email", address: "owner@example.com" }
          }, origin).pipe(asRequest(call(tx)))
        ).pipe(Effect.flatten)

        const invite = yield* Pairing.invite(owner).pipe(
          Effect.provideService(TelegramConfig, {
            token: Redacted.make("123:test"),
            username: "test_bot",
            environment: "production",
            webhookSecret: undefined
          })
        )
        assert.isNotNull(invite)
        const code = new URL(invite!.url).searchParams.get("start")!
        const sender = { chatId: "12345", telegramUserId: "12345", name: null }
        assert.strictEqual(yield* Pairing.redeem(code, { ...sender, telegramUserId: "other" }), "refused")
        assert.strictEqual(yield* Pairing.redeem(code, sender), "linked")
        const checkBot = (token: string) =>
          db.transaction((tx) => linkStatus(tx, owner)).pipe(
            Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEGRAM_BOT_TOKEN: token })))
          )
        assert.isNotNull(yield* checkBot("123:rotated"))
        assert.isNull(yield* checkBot("321:other"))
        const switched = yield* Channels.list(owner).pipe(
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEGRAM_BOT_TOKEN: "321:other" })))
        )
        assert.isNull(switched.find((channel) => channel.kind === "telegram")?.verified)
        assert.strictEqual(yield* Pairing.redeem(code, sender), "refused")
        const device = yield* db.transaction((tx) =>
          Channels.register({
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
          }, origin).pipe(asRequest(call(tx)))
        ).pipe(Effect.flatten)

        assert.deepEqual(
          yield* db.transaction((tx) => Channels.verify(email.id, proof(mail[0])).pipe(asRequest(call(tx)))),
          {
            verified: true
          }
        )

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

        const two = yield* db.transaction((tx) => Inbox.send(tx, owner, { ...message, dedupe: "two" }))
        assert.strictEqual(two.id, one.id)
        assert.notStrictEqual(two.occurrence, one.occurrence)
        assert.deepEqual(yield* db.transaction((tx) => Inbox.send(tx, owner, { ...message, dedupe: "one" })), one)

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
      }).pipe(Effect.provide([runtime, services]))
    }))

  it.effect("routes one linked chat to the selected job and expires replies on unlink", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const { services, telegram, forward } = yield* receiver

    yield* Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2027, 0, 3))
      const db = yield* Database
      const account = telegramOwner
      const journal = botApp("journal")
      const tasks = botApp("tasks")

      yield* db.insert(owner).values({ id: account }).onConflictDoNothing()
      yield* db.insert(installations).values([journal, tasks])

      const invite = yield* Pairing.invite(account).pipe(
        Effect.provideService(TelegramConfig, {
          token: Redacted.make("123:test"),
          username: "test_bot",
          environment: "production",
          webhookSecret: undefined
        })
      )
      const code = new URL(invite!.url).searchParams.get("start")!
      yield* Pairing.redeem(code, { chatId: "617", telegramUserId: "617", name: null })
      yield* db.transaction((tx) => save(tx, account, {
        app: "*",
        category: "*",
        rule: { channels: ["telegram"], timezone: "UTC", urgentBypass: false, dailyLimit: 1 }
      }))

      const alert = {
        category: "review",
        urgency: "normal",
        title: "Secret",
        summary: "Never preview",
        dedupe: "one",
        interaction: { command: "create" }
      }
      const item = yield* notify(account, journal, "review", alert)
      yield* tick

      assert.notInclude(telegram[0], "Secret")

      const decodeMessage = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Struct({
        text: Schema.String,
        reply_markup: Schema.Struct({
          inline_keyboard: Schema.Array(
            Schema.Array(Schema.Struct({ text: Schema.String, callback_data: Schema.String }))
          )
        })
      })))
      const button = (body: string) =>
        decodeMessage(body).reply_markup.inline_keyboard[0][0].callback_data.split("\u001f")[1]
      const token = button(telegram[0])
      assert.lengthOf(token, 43)
      const message = { chat: "617", user: "617", text: "/journal create One", raw: { update_id: 1 } }

      assert.sameMembers(yield* Effect.all([route(message), route(message)], { concurrency: 2 }), [
        "queued",
        "duplicate"
      ])
      const webhookToken = secretHex()
      const request = yield* webhook(db, forward, "production", webhookToken)
      const source = { chat: { id: 617, type: "private" }, from: { id: 617, is_bot: false }, date: 1777102000 }
      assert.strictEqual(
        (yield* request(webhookToken, {
          update_id: 2,
          message: {
            ...source,
            message_id: 42,
            text: "/app tasks create Two",
            entities: [{ type: "bot_command", offset: 0, length: 4 }]
          }
        })).status,
        200
      )
      assert.strictEqual(yield* route({ ...message, user: "123", token, raw: { update_id: 3 } }), "unlinked")
      assert.strictEqual(yield* route({ ...message, text: "private", raw: { update_id: 4 } }), "choose")
      assert.strictEqual(
        (yield* request(webhookToken, {
          update_id: 5,
          message: {
            ...source,
            message_id: 43,
            text: "reply",
            reply_to_message: {
              message_id: 40,
              from: { id: 123, is_bot: true },
              reply_markup: { inline_keyboard: [[{ callback_data: "respond\u001f" + token }]] }
            }
          }
        })).status,
        200
      )
      assert.strictEqual(yield* route({ ...message, text: "repeat", token, raw: { update_id: 6 } }), "expired")

      const suppressed = yield* notify(account, journal, "review", { ...alert, dedupe: "two" })
      yield* notify(account, tasks, "review", alert)
      yield* tick
      yield* tick

      assert.lengthOf(telegram, 2)
      assert.strictEqual((yield* Inbox.inspect(account, suppressed.id)).history[0].reason, "Daily limit reached")
      const [sent] = (yield* Inbox.inspect(account, item.id)).history

      // Reproduce a process loss after the provider received the message and before the receipt settled.
      yield* db.update(deliveries).set({ state: "sending", due: 0 }).where(eq(deliveries.batch, sent.batch!))
      yield* tick
      assert.strictEqual((yield* Inbox.inspect(account, item.id)).history[0].state, "unknown")
      assert.lengthOf(telegram, 2)

      const callback = "respond\u001f" + button(telegram[1])
      const click = {
        update_id: 8,
        callback_query: {
          id: "callback",
          from: source.from,
          data: callback,
          message: {
            ...source,
            message_id: 47,
            from: { id: 123, is_bot: true },
            reply_markup: { inline_keyboard: [[{ callback_data: callback }]] }
          }
        }
      }
      assert.strictEqual((yield* request(webhookToken, click)).status, 200)
      assert.strictEqual((yield* request(webhookToken, click)).status, 200)
      const link = yield* db.transaction((tx) => linkStatus(tx, account))
      const response = {
        ...alert,
        dedupe: "reply",
        summary: "Choose an action",
        interaction: {
          command: "create",
          choices: [{ label: "Save", key: "opaque.action" }, { label: "Later", key: "opaque.later" }]
        }
      }
      yield* notify(account, journal, "review", response).pipe(
        expectFailure({ _tag: "ServiceError", reason: "Denied" })
      )
      yield* db.transaction((tx) => save(tx, account, {
        app: "*",
        category: "*",
        rule: { channels: ["telegram"], timezone: "UTC", urgentBypass: false }
      }))
      yield* notify(account, journal, "review", response, undefined, link!.link)
      yield* tick

      const reply = decodeMessage(telegram[2])

      assert.strictEqual(reply.text, "From journal\nChoose an action")
      assert.strictEqual(reply.reply_markup.inline_keyboard[0][0].text, "Save")
      assert.notInclude(telegram[2], "opaque.action")
      assert.strictEqual(
        yield* route({ ...message, text: "", token: button(telegram[2]), raw: { update_id: 9 } }),
        "queued"
      )

      const later = reply.reply_markup.inline_keyboard[1][0].callback_data.split("\u001f")[1]

      assert.strictEqual(yield* route({ ...message, text: "", token: later, raw: { update_id: 10 } }), "expired")
      const platform = yield* notify(account, tasks, "review", { ...alert, platform: true }).pipe(
        expectFailure({ _tag: "SchemaError" })
      )
      assert.include(platform.message, "[\"platform\"]")

      const revoked = yield* notify(account, tasks, "review", { ...alert, dedupe: "revoked" })
      yield* db.update(installations).set({ grants: ["jobs.run"] }).where(eq(installations.id, tasks.id))

      yield* db.transaction((tx) => Effect.gen(function*() {
        const id = yield* publish(tx, { app: tasks.id, name: "workflow.approval.requested", id: randomUUID() })
        const [event] = yield* tx.select().from(outbox).where(eq(outbox.id, id))
        yield* Inbox.enqueue(tx, event)
      }))
      yield* tick
      yield* tick

      const [approval] = yield* Inbox.list(account, { app: tasks.id, category: "approval" })
      assert.strictEqual((yield* Inbox.inspect(account, revoked.id)).history[0].state, "muted")
      assert.strictEqual((yield* Inbox.inspect(account, approval.id)).history[0].attempts, 1)

      const unreadList = yield* digest(account)

      assert.include(unreadList, "journal / ")
      assert.notInclude(unreadList, journal.id)
      assert.include(yield* overview(account), "1 unread approval alert.")

      yield* Pairing.unlink(account)
      assert.strictEqual(yield* route({ ...message, token: button(telegram[1]), raw: { update_id: 7 } }), "unlinked")
      // Other cases start jobs for the same owner, so read back only this case's apps.
      const jobs = yield* db.select({ app: runs.app, input: runs.input }).from(runs).where(
        and(eq(runs.principal, account), inArray(runs.app, [journal.id, tasks.id]))
      )
      assert.sameDeepMembers(jobs, [
        { app: journal.id, input: { command: "create", text: "One" } },
        { app: journal.id, input: { command: "create", text: "", interaction: "opaque.action" } },
        { app: journal.id, input: { command: "create", text: "reply", interaction: "one" } },
        { app: tasks.id, input: { command: "create", text: "Two" } },
        { app: tasks.id, input: { command: "create", text: "", interaction: "one" } }
      ])
    }).pipe(Effect.provide([runtime, services]))
  }))

  it.effect("a photo belongs to its linked worker lease and the file identifier stays with the issuer", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const account = telegramOwner
        const token = randomUUID()
        const app = { ...botApp("albums"), credential: sha256Base64Url(token) }
        yield* db.insert(owner).values({ id: account }).onConflictDoNothing()
        yield* db.insert(installations).values(app)
        const invite = yield* Pairing.invite(account).pipe(
          Effect.provideService(TelegramConfig, {
            token: Redacted.make("333:test"),
            username: "albums_test",
            environment: "production",
            webhookSecret: undefined
          })
        )
        yield* Pairing.redeem(new URL(invite!.url).searchParams.get("start")!, {
          chatId: "333",
          telegramUserId: "333",
          name: null
        })
        const send = (update_id: number, file_size: number) => route({
          chat: "333",
          user: "333",
          text: "/app albums create file",
          raw: { update_id, message: { photo: [{ file_id: "private-file", width: 300, height: 300, file_size }] } }
        })
        assert.strictEqual(yield* send(201, 5000001), "invalid")
        assert.strictEqual(yield* send(202, 3), "queued")
        const worker = randomUUID()
        const poll = (wire: typeof Command.Encoded["operation"]) =>
          Effect.flatMap(
            Schema.decodeUnknownEffect(Command.fields.operation)(wire).pipe(Effect.orDie),
            (operation) =>
              db.transaction((tx) =>
                exchange(
                  token,
                  {
                    protocol: 1,
                    installation: app.id,
                    worker,
                    release: "1.0.0",
                    application: app.slug,
                    operation
                  },
                  () => Effect.succeed(false),
                  linkStatus
                ).pipe(asRequest({ tx, actor: undefined, origin, traceId: randomUUID(), now: 0, apps: [] }))
              )
          )
        const claim = yield* poll({ _tag: "Claim" })
        if (!claim || claim === true) return assert.fail("Expected claim")
        assert.strictEqual(claim.telegram?.photo, true)
        assert.notInclude(JSON.stringify(claim), "private-file")
        const request = {
          _tag: "Service" as const,
          id: claim.id,
          generation: claim.generation,
          capability: "telegram.commands" as const,
          resource: "photo",
          payload: null
        }
        assert.strictEqual(yield* poll(request), true)
        yield* Pairing.unlink(account)
        yield* poll(request).pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
      }).pipe(
        Effect.provide([runtime, configured({ TELEGRAM_BOT_TOKEN: "333:test" })])
      )
    }))

  it.effect("returns only photo bytes and bounds the real stream even without a declared length", () =>
    Effect.gen(function*() {
      const fetchPhoto = (size: number) =>
        readPhoto("telegram-file").pipe(
          Effect.provide(
            configured({ TELEGRAM_BOT_TOKEN: "123:" + secretHex() })
          ),
          Effect.provideService(FetchHttpClient.Fetch, async (url, init) => {
            assert.strictEqual(init?.redirect, "manual")
            if (String(url).endsWith("/getFile")) {
              return Response.json({ ok: true, result: { file_path: "photos/image.jpg" } })
            }
            const image = new Response(new Uint8Array(size))
            Object.defineProperty(image, "url", { value: String(url) })
            return image
          })
        )
      assert.strictEqual(yield* fetchPhoto(3), "AAAA")
      assert.deepInclude(yield* Effect.flip(fetchPhoto(5000001)), { _tag: "TelegramError", reason: "PhotoUnavailable" })
    }).pipe(Effect.provide(FetchHttpClient.layer)))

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

        const rejected = yield* db.transaction((tx) =>
          invite({ ...request, email: "bounce@example.com" }).pipe(asRequest(call(tx)))
        )
          .pipe(Effect.flatten)

        assert.strictEqual(rejected.delivery, "rejected")

        const invitation = yield* db.transaction((tx) => invite(request).pipe(asRequest(call(tx)))).pipe(Effect.flatten)
        const link = mail[1].match(/\/auth#invite=([\w-]{43})/)?.[1] ?? ""

        assert.lengthOf(link, 43)
        assert.isFalse(yield* db.transaction((tx) => invitationValid(sha256Base64Url(link)).pipe(asRequest(call(tx)))))

        const verify = (secret?: string) =>
          db.transaction((tx) =>
            verifyInvite({ link, code: secret }).pipe(
              asRequest({ ...call(tx), actor: undefined, now: now + (secret ? 62000 : 0) })
            )
          ).pipe(Effect.flatten)

        yield* db.transaction((tx) => verifyInvite({ link }).pipe(asRequest({ ...call(tx), actor: undefined }))).pipe(
          Effect.flatten
        )

        const first = proof(mail[2])

        yield* db.transaction((tx) =>
          verifyInvite({ link }).pipe(asRequest({ ...call(tx), actor: undefined, now: now + 61000 }))
        ).pipe(
          Effect.flatten
        )

        assert.deepEqual(yield* verify(first), { verified: false })

        const result = yield* verify(proof(mail[3]))

        if (!("invitation" in result) || !result.invitation) return yield* Effect.die("Missing enrollment token")

        assert.isTrue(
          yield* db.transaction((tx) => invitationValid(sha256Base64Url(result.invitation)).pipe(asRequest(call(tx))))
        )
        yield* verify(proof(mail[3])).pipe(expectFailure({ _tag: "Missing" }))

        yield* db.transaction((tx) => invitationAccess("cancel", { id: invitation.id }).pipe(asRequest(call(tx))))

        assert.isFalse(
          yield* db.transaction((tx) => invitationValid(sha256Base64Url(result.invitation)).pipe(asRequest(call(tx))))
        )

        const revoked = yield* db.transaction((tx) => invite(request).pipe(asRequest(call(tx)))).pipe(Effect.flatten)
        const revokedLink = mail[4].match(/#invite=([\w-]{43})/)?.[1] ?? ""

        // The dispatcher scrubs a revoked link on its next pass, so revoking wakes it instead of waiting for expiry.
        const cancelled = yield* wakes(
          db.transaction((tx) => invitationAccess("cancel", { id: revoked.id }).pipe(asRequest(call(tx))))
        )

        assert.include(cancelled, "notifications")

        yield* db.transaction((tx) => verifyInvite({ link: revokedLink }).pipe(asRequest(call(tx)))).pipe(
          Effect.flatten
        ).pipe(
          expectFailure({ _tag: "Missing" })
        )
        assert.lengthOf(mail, 5)

        yield* TestClock.setTime(now + 3600000)
        yield* tick

        const pending = yield* db.select({ link: challenges.link, code: challenges.code }).from(challenges)

        assert.isTrue(pending.every((item) => item.link === null && item.code === null))
      }).pipe(Effect.provide([runtime, services]))
    }))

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

  it.effect("reports one recovery incident and one resolution across repeated polls", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const db = yield* Database
      yield* db.insert(owner).values({ id: telegramOwner }).onConflictDoNothing()
      const [account] = yield* db.select().from(owner)
      const healthy = recordRecovery({ external_core_snapshot_status: 1 })
      const failing = recordRecovery({ external_core_snapshot_status: 0 })

      yield* healthy
      yield* Effect.all([failing, failing], { concurrency: 2 })
      assert.strictEqual((yield* Inbox.unread(account.id, "recovery")).count, 1)
      yield* TestClock.adjust("1 minute")
      yield* healthy
      yield* healthy
      assert.strictEqual((yield* Inbox.unread(account.id, "recovery")).count, 2)
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("asks a stale owner to sign in again before inviting a Telegram chat", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const routes = notifications([])
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(routes.group)).pipe(
          Layer.provide(routes.layer),
          Layer.provide([ownerSession([]), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(
        Layer.provide([
          TelegramConfig.layer,
          Credentials.optionalLayer.pipe(Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer]))
        ]),
        Layer.provideMerge(NodeHttpServer.layerTest),
        Layer.provideMerge(runtime)
      )

      yield* TestClock.setTime(now)

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const token = randomUUID()
        const [family] = yield* db.insert(families).values({
          subject: randomUUID(),
          digest: randomUUID(),
          kind: "owner",
          verified: now - 3600000,
          expires: now + 600000
        }).returning()
        yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

        const response = yield* client.execute(HttpClientRequest.post("/system/notifications/telegram", {
          headers: {
            host,
            origin: "https://console.example.test",
            cookie: appCookie("system") + "=" + token,
            "x-csrf": csrfProof(token, "system")
          }
        }))

        assert.strictEqual(response.status, 403)
        assert.deepStrictEqual(yield* response.json, { _tag: "FreshSignInRequired" })
      }).pipe(Effect.provide(server))
    }).pipe(Effect.scoped))
})
