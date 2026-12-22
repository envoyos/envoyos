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
import { challenges, channels, deliveries, telegramLinks, updates } from "@envoyos/notifications/Schema"
import { readPhoto } from "@envoyos/notifications/telegram/Photo"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { verifyBot } from "@envoyos/notifications/telegram/Verification"
import { linkStatus, route } from "@envoyos/notifications/TelegramCommands"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { deliver } from "@envoyos/notifications/Transport"
import { type InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { Command } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { exchange } from "@envoyos/workflows/Leases"
import { runs } from "@envoyos/workflows/Schema"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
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
import { freshOwner } from "../fixtures/Owner.ts"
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

const telegramConfig = {
  token: Redacted.make("123:test"),
  username: "test_bot",
  environment: "production",
  webhookSecret: undefined
} as const

// Runs `test` on the workspace database with a fresh notification receiver, the clock set to `time` first so the
// connection pool starts on it.
const withReceiver = Effect.fnUntraced(function*<A, E, R>(
  time: number,
  test: (fixture: Effect.Success<typeof receiver>) => Effect.Effect<A, E, R>
) {
  yield* TestClock.setTime(time)
  const { runtime } = yield* Postgres
  const fixture = yield* receiver

  return yield* test(fixture).pipe(Effect.provide([runtime, fixture.services]))
})

// A fresh owner with no Telegram state left by earlier cases. Chat ids and update ids are unique across owners, and
// the dispatcher sends every owner's due deliveries through this case's receiver.
const owned = Effect.gen(function*() {
  const db = yield* Database
  const { id, actor: ownerActor } = yield* freshOwner

  // A Telegram channel must keep its link unless it is disabled, as unlinking leaves it.
  yield* db.update(channels).set({ disabled: now }).where(and(eq(channels.kind, "telegram"), isNull(channels.disabled)))
  yield* db.delete(telegramLinks)
  yield* db.delete(updates)
  yield* db.update(deliveries).set({ state: "muted" }).where(inArray(deliveries.state, ["pending", "sending"]))

  const request = (tx: Transaction) => ({ tx, actor: ownerActor, apps: ["alpha"], origin, now, traceId: randomUUID() })

  return { db, owner: id, request }
})

type Owned = Effect.Success<typeof owned>

const telegramCode = Effect.fnUntraced(function*(account: OwnerId) {
  const invitation = yield* Pairing.invite(account).pipe(Effect.provideService(TelegramConfig, telegramConfig))
  if (!invitation) return yield* Effect.die("Expected a Telegram invitation")

  return new URL(invitation.url).searchParams.get("start")!
})

const privateMessage = {
  app: "alpha",
  category: "test",
  title: "Private",
  summary: "No details leave",
  group: "failures",
  urgency: "normal"
} as const

const verifiedEmail = Effect.fnUntraced(function*({ db, request }: Owned, mail: Array<string>) {
  const email = yield* db.transaction((tx) =>
    Channels.register({
      label: "Mail",
      destination: { kind: "email", address: "owner@example.com" }
    }, origin).pipe(asRequest(request(tx)))
  ).pipe(Effect.flatten)

  const verified = yield* db.transaction((tx) =>
    Channels.verify(email.id, proof(mail.at(-1)!)).pipe(asRequest(request(tx)))
  )
  assert.deepEqual(verified, { verified: true })

  return email
})

// Queues two grouped messages and one of another category for email, Telegram and push during the owner's quiet
// hours, mutes that category, then runs two concurrent dispatcher passes after the digest window opens.
const digested = Effect.fnUntraced(function*({ mail }: Effect.Success<typeof receiver>) {
  const context = yield* owned
  const { db, owner, request } = context

  yield* verifiedEmail(context, mail)
  yield* Pairing.redeem(yield* telegramCode(owner), { chatId: "12345", telegramUserId: "12345", name: null })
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
    }, origin).pipe(asRequest(request(tx)))
  ).pipe(Effect.flatten)

  const rule = {
    timezone: "UTC",
    channels: ["email", "telegram", "push"],
    urgentBypass: false,
    quiet: { start: 1320, end: 60 },
    digest: { minute: 60 }
  } as const
  yield* db.transaction((tx) => save(tx, owner, { app: "*", category: "*", rule }))

  const send = (dedupe: string, category: string = privateMessage.category) =>
    db.transaction((tx) => Inbox.send(tx, owner, { ...privateMessage, dedupe, category }))
  const one = yield* send("one")
  yield* send("two")
  yield* send("three", "mute")
  yield* tick
  const mailedBeforeWindow = mail.length

  yield* db.transaction((tx) => save(tx, owner, { app: "alpha", category: "mute", rule: { ...rule, channels: [] } }))
  yield* TestClock.adjust("71 minutes")
  yield* Effect.all([tick, tick], { concurrency: 2 })

  return { ...context, device, one, mailedBeforeWindow }
})

const decodeMessage = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Struct({
  text: Schema.String,
  reply_markup: Schema.Struct({
    inline_keyboard: Schema.Array(
      Schema.Array(Schema.Struct({ text: Schema.String, callback_data: Schema.String }))
    )
  })
})))

const button = (body: string) => decodeMessage(body).reply_markup.inline_keyboard[0][0].callback_data.split("\u001f")[1]

const alert = {
  category: "review",
  urgency: "normal",
  title: "Secret",
  summary: "Never preview",
  dedupe: "one",
  interaction: { command: "create" }
}

const chatMessage = { chat: "617", user: "617", text: "/journal create One", raw: { update_id: 1 } }

const chatSource = { chat: { id: 617, type: "private" }, from: { id: 617, is_bot: false }, date: 1777102000 }

// A fresh owner whose Telegram chat 617 is linked, with Journal and Tasks installed and one Telegram alert a day per
// app. Earlier cases installed the same slugs, so their installations go first.
const linkedApps = Effect.gen(function*() {
  const context = yield* owned
  const { db, owner } = context
  const journal = botApp("journal")
  const tasks = botApp("tasks")

  yield* db.delete(installations).where(inArray(installations.slug, [journal.slug, tasks.slug]))
  yield* db.insert(installations).values([journal, tasks])
  yield* Pairing.redeem(yield* telegramCode(owner), { chatId: "617", telegramUserId: "617", name: null })
  yield* db.transaction((tx) =>
    save(tx, owner, {
      app: "*",
      category: "*",
      rule: { channels: ["telegram"], timezone: "UTC", urgentBypass: false, dailyLimit: 1 }
    })
  )

  const jobs = db.select({ app: runs.app, input: runs.input }).from(runs).where(eq(runs.principal, owner))

  return { ...context, journal, tasks, jobs }
})

// Sends one Journal alert that accepts a reply and returns its reply token.
const alerted = Effect.fnUntraced(function*({ telegram }: Effect.Success<typeof receiver>) {
  const context = yield* linkedApps
  const item = yield* notify(context.owner, context.journal, "review", alert)
  yield* tick

  return { ...context, item, token: button(telegram[0]) }
})

const choices = {
  ...alert,
  dedupe: "reply",
  summary: "Choose an action",
  interaction: {
    command: "create",
    choices: [{ label: "Save", key: "opaque.action" }, { label: "Later", key: "opaque.later" }]
  }
}

const requestApproval = Effect.fnUntraced(function*(app: InstallationId) {
  const db = yield* Database

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const id = yield* publish(tx, { app, name: "workflow.approval.requested", id: randomUUID() })
      const [event] = yield* tx.select().from(outbox).where(eq(outbox.id, id))

      yield* Inbox.enqueue(tx, event)
    })
  )
})

const guestInvitation = {
  email: "reader@example.com",
  app: "alpha",
  role: "reader",
  label: "Reader",
  days: 1,
  redeemHours: 1
}

// Invites a guest by email and returns the mailed link. `ask` requests a code for it at a time, `verify` checks a code
// a minute after the first request, and `valid` says whether an invitation token can be redeemed.
const mailedInvitation = Effect.fnUntraced(function*(mail: Array<string>) {
  const db = yield* Database
  const invitation = yield* db.transaction((tx) => invite(guestInvitation).pipe(asRequest(call(tx)))).pipe(
    Effect.flatten
  )
  const link = mail.at(-1)?.match(/\/auth#invite=([\w-]{43})/)?.[1] ?? ""

  const ask = (at: number) =>
    db.transaction((tx) => verifyInvite({ link }).pipe(asRequest({ ...call(tx), actor: undefined, now: at }))).pipe(
      Effect.flatten
    )
  const verify = (code: string) =>
    db.transaction((tx) =>
      verifyInvite({ link, code }).pipe(asRequest({ ...call(tx), actor: undefined, now: now + 62000 }))
    ).pipe(Effect.flatten)
  const valid = (token: string) =>
    db.transaction((tx) => invitationValid(sha256Base64Url(token)).pipe(asRequest(call(tx))))

  return { db, invitation, link, ask, verify, valid }
})

// Verifies the mailed code of a guest invitation and returns the invitation token it issued.
const enrolled = Effect.fnUntraced(function*(mail: Array<string>) {
  const context = yield* mailedInvitation(mail)
  yield* context.ask(now)
  const code = proof(mail.at(-1)!)

  const result = yield* context.verify(code)
  if (!("invitation" in result) || !result.invitation) return yield* Effect.die("Missing enrollment token")

  return { ...context, code, enrollment: result.invitation }
})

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

  it.effect("links a Telegram chat only for the invited user and refuses a used code", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const { owner } = yield* owned
        const code = yield* telegramCode(owner)
        const sender = { chatId: "12345", telegramUserId: "12345", name: null }

        assert.strictEqual(yield* Pairing.redeem(code, { ...sender, telegramUserId: "other" }), "refused")
        assert.strictEqual(yield* Pairing.redeem(code, sender), "linked")
        assert.strictEqual(yield* Pairing.redeem(code, sender), "refused")
      })))

  it.effect("keeps a Telegram link across a token rotation and hides it from another bot", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const { db, owner } = yield* owned
        yield* Pairing.redeem(yield* telegramCode(owner), { chatId: "12345", telegramUserId: "12345", name: null })
        const withBot = (token: string) =>
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ TELEGRAM_BOT_TOKEN: token })))

        assert.isNotNull(yield* db.transaction((tx) => linkStatus(tx, owner)).pipe(withBot("123:rotated")))
        assert.isNull(yield* db.transaction((tx) => linkStatus(tx, owner)).pipe(withBot("321:other")))
        const switched = yield* Channels.list(owner).pipe(withBot("321:other"))
        assert.isNull(switched.find((channel) => channel.kind === "telegram")?.verified)
      })))

  it.effect("groups notifications and returns the first occurrence for a repeated dedupe key", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const { db, owner } = yield* owned
        const send = (dedupe: string, category: string = privateMessage.category) =>
          db.transaction((tx) => Inbox.send(tx, owner, { ...privateMessage, dedupe, category }))

        const one = yield* send("one")
        assert.deepEqual(yield* send("one"), one)

        const two = yield* send("two")
        assert.strictEqual(two.id, one.id)
        assert.notStrictEqual(two.occurrence, one.occurrence)
        assert.deepEqual(yield* send("one"), one)

        yield* send("three", "mute")
        assert.strictEqual((yield* Inbox.unread(owner)).count, 2)
        assert.strictEqual((yield* Inbox.list(owner, { category: "test" }))[0].count, 2)
      })))

  it.effect("sends one digest email without titles and leaves out a category muted after it was queued", () =>
    withReceiver(now, (fixture) =>
      Effect.gen(function*() {
        const { mail } = fixture
        const { mailedBeforeWindow } = yield* digested(fixture)

        assert.strictEqual(mailedBeforeWindow, 1)
        assert.lengthOf(mail, 2)
        assert.include(mail[1], "2 new EnvoyOS notifications")
        assert.notInclude(mail[1], "Private")
      })))

  it.effect("disables a push device the provider rejects and sends it no details", () =>
    withReceiver(now, (fixture) =>
      Effect.gen(function*() {
        const { push } = fixture
        const { owner, device } = yield* digested(fixture)

        assert.lengthOf(push, 1)
        assert.notInclude(push[0], "notifications")
        assert.isNotNull((yield* Channels.list(owner)).find((row) => row.id === device.id)?.disabled)
      })))

  it.effect("records each channel's outcome, an uncertain Telegram send included, without marking items read", () =>
    withReceiver(now, (fixture) =>
      Effect.gen(function*() {
        const { telegram } = fixture
        const { owner, one } = yield* digested(fixture)

        assert.lengthOf(telegram, 1)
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
      })))

  it.effect("marks one item read, then the remaining one", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const { db, owner } = yield* owned
        const send = (dedupe: string, category: string = privateMessage.category) =>
          db.transaction((tx) => Inbox.send(tx, owner, { ...privateMessage, dedupe, category }))
        const one = yield* send("one")
        yield* send("two")
        yield* send("three", "mute")

        assert.strictEqual((yield* db.transaction((tx) => Inbox.markRead(tx, owner, one.id))).count, 1)
        assert.strictEqual((yield* db.transaction((tx) => Inbox.markRead(tx, owner, one.id))).count, 0)
        assert.strictEqual((yield* db.transaction((tx) => Inbox.markRead(tx, owner))).count, 1)
      })))

  it.effect("holds a test notification through the repeated quiet hour when clocks fall back", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const context = yield* owned
        const { db, owner } = context
        yield* verifiedEmail(context, mail)

        // The second 01:15 in New York is still inside the quiet window.
        yield* TestClock.setTime(Date.parse("2026-11-01T06:15Z"))
        yield* db.transaction((tx) =>
          save(tx, owner, {
            app: "*",
            category: "*",
            rule: {
              channels: ["email"],
              timezone: "America/New_York",
              urgentBypass: false,
              quiet: { start: 0, end: 90 }
            }
          })
        )
        const repeated = yield* Inbox.test(owner)

        const scheduled = yield* Inbox.inspect(owner, repeated.id)
        assert.strictEqual(scheduled.history[0].due, Date.parse("2026-11-01T06:30Z"))
      })))

  it.effect("sends a Telegram alert without its title and with a reply token", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        const { token } = yield* alerted(fixture)

        assert.notInclude(fixture.telegram[0], "Secret")
        assert.lengthOf(token, 43)
      })))

  it.effect("queues one job for a command delivered twice at once", () =>
    withReceiver(Date.UTC(2027, 0, 3), () =>
      Effect.gen(function*() {
        const { journal, jobs } = yield* linkedApps

        const routed = yield* Effect.all([route(chatMessage), route(chatMessage)], { concurrency: 2 })

        assert.sameMembers(routed, ["queued", "duplicate"])
        assert.sameDeepMembers(yield* jobs, [{ app: journal.id, input: { command: "create", text: "One" } }])
      })))

  it.effect("queues a job for an app command received by webhook", () =>
    withReceiver(Date.UTC(2027, 0, 3), ({ forward }) =>
      Effect.gen(function*() {
        const { db, tasks, jobs } = yield* linkedApps
        const secret = secretHex()
        const request = yield* webhook(db, forward, "production", secret)

        const response = yield* request(secret, {
          update_id: 2,
          message: {
            ...chatSource,
            message_id: 42,
            text: "/app tasks create Two",
            entities: [{ type: "bot_command", offset: 0, length: 4 }]
          }
        })

        assert.strictEqual(response.status, 200)
        assert.sameDeepMembers(yield* jobs, [{ app: tasks.id, input: { command: "create", text: "Two" } }])
      })))

  it.effect("refuses a reply token from another Telegram user", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        const { token } = yield* alerted(fixture)

        assert.strictEqual(yield* route({ ...chatMessage, user: "123", token, raw: { update_id: 3 } }), "unlinked")
      })))

  it.effect("asks which alert plain text answers instead of forwarding it", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        yield* alerted(fixture)

        assert.strictEqual(yield* route({ ...chatMessage, text: "private", raw: { update_id: 4 } }), "choose")
      })))

  it.effect("queues a reply to an alert once and expires its token", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        const { db, journal, token, jobs } = yield* alerted(fixture)
        const secret = secretHex()
        const request = yield* webhook(db, fixture.forward, "production", secret)

        const response = yield* request(secret, {
          update_id: 5,
          message: {
            ...chatSource,
            message_id: 43,
            text: "reply",
            reply_to_message: {
              message_id: 40,
              from: { id: 123, is_bot: true },
              reply_markup: { inline_keyboard: [[{ callback_data: "respond\u001f" + token }]] }
            }
          }
        })

        assert.strictEqual(response.status, 200)
        assert.strictEqual(yield* route({ ...chatMessage, text: "repeat", token, raw: { update_id: 6 } }), "expired")
        assert.sameDeepMembers(yield* jobs, [
          { app: journal.id, input: { command: "create", text: "reply", interaction: "one" } }
        ])
      })))

  it.effect("suppresses an app's alerts past its daily limit without limiting another app", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        const { owner, journal, tasks } = yield* alerted(fixture)

        const suppressed = yield* notify(owner, journal, "review", { ...alert, dedupe: "two" })
        yield* notify(owner, tasks, "review", alert)
        yield* tick
        yield* tick

        assert.lengthOf(fixture.telegram, 2)
        assert.strictEqual((yield* Inbox.inspect(owner, suppressed.id)).history[0].reason, "Daily limit reached")
      })))

  it.effect("marks a Telegram send unknown without resending it when its receipt was lost", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        const { db, owner, item } = yield* alerted(fixture)
        const [sent] = (yield* Inbox.inspect(owner, item.id)).history

        // Reproduce a process loss after the provider received the message and before the receipt settled.
        yield* db.update(deliveries).set({ state: "sending", due: 0 }).where(eq(deliveries.batch, sent.batch!))
        yield* tick

        assert.strictEqual((yield* Inbox.inspect(owner, item.id)).history[0].state, "unknown")
        assert.lengthOf(fixture.telegram, 1)
      })))

  it.effect("queues one job for a button pressed twice", () =>
    withReceiver(Date.UTC(2027, 0, 3), ({ telegram, forward }) =>
      Effect.gen(function*() {
        const { db, owner, tasks, jobs } = yield* linkedApps
        yield* notify(owner, tasks, "review", alert)
        yield* tick
        const secret = secretHex()
        const request = yield* webhook(db, forward, "production", secret)
        const callback = "respond\u001f" + button(telegram[0])
        const click = {
          update_id: 8,
          callback_query: {
            id: "callback",
            from: chatSource.from,
            data: callback,
            message: {
              ...chatSource,
              message_id: 47,
              from: { id: 123, is_bot: true },
              reply_markup: { inline_keyboard: [[{ callback_data: callback }]] }
            }
          }
        }

        assert.strictEqual((yield* request(secret, click)).status, 200)
        assert.strictEqual((yield* request(secret, click)).status, 200)
        assert.sameDeepMembers(yield* jobs, [{
          app: tasks.id,
          input: { command: "create", text: "", interaction: "one" }
        }])
      })))

  it.effect("denies a reply with choices that names no Telegram link", () =>
    withReceiver(Date.UTC(2027, 0, 3), () =>
      Effect.gen(function*() {
        const { owner, journal } = yield* linkedApps

        yield* notify(owner, journal, "review", choices).pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
      })))

  it.effect("sends choices under the app's name without their keys and expires the others once one is chosen", () =>
    withReceiver(Date.UTC(2027, 0, 3), ({ telegram }) =>
      Effect.gen(function*() {
        const { db, owner, journal, jobs } = yield* linkedApps
        const link = yield* db.transaction((tx) => linkStatus(tx, owner))

        yield* notify(owner, journal, "review", choices, undefined, link!.link)
        yield* tick

        const reply = decodeMessage(telegram[0])
        assert.strictEqual(reply.text, "From journal\nChoose an action")
        assert.strictEqual(reply.reply_markup.inline_keyboard[0][0].text, "Save")
        assert.notInclude(telegram[0], "opaque.action")

        const later = reply.reply_markup.inline_keyboard[1][0].callback_data.split("\u001f")[1]
        assert.strictEqual(
          yield* route({ ...chatMessage, text: "", token: button(telegram[0]), raw: { update_id: 9 } }),
          "queued"
        )
        assert.strictEqual(yield* route({ ...chatMessage, text: "", token: later, raw: { update_id: 10 } }), "expired")
        assert.sameDeepMembers(yield* jobs, [
          { app: journal.id, input: { command: "create", text: "", interaction: "opaque.action" } }
        ])
      })))

  it.effect("rejects a platform flag from an app's notification", () =>
    withReceiver(Date.UTC(2027, 0, 3), () =>
      Effect.gen(function*() {
        const { owner, tasks } = yield* linkedApps

        const failure = yield* notify(owner, tasks, "review", { ...alert, platform: true }).pipe(
          expectFailure({ _tag: "SchemaError" })
        )

        assert.include(failure.message, "[\"platform\"]")
      })))

  it.effect("mutes a queued alert of an app that lost its grant but delivers its approval request", () =>
    withReceiver(Date.UTC(2027, 0, 3), () =>
      Effect.gen(function*() {
        const { db, owner, tasks } = yield* linkedApps
        const revoked = yield* notify(owner, tasks, "review", { ...alert, dedupe: "revoked" })

        yield* db.update(installations).set({ grants: ["jobs.run"] }).where(eq(installations.id, tasks.id))
        yield* requestApproval(tasks.id)
        yield* tick
        yield* tick

        const [approval] = yield* Inbox.list(owner, { app: tasks.id, category: "approval" })
        assert.strictEqual((yield* Inbox.inspect(owner, revoked.id)).history[0].state, "muted")
        assert.strictEqual((yield* Inbox.inspect(owner, approval.id)).history[0].attempts, 1)
      })))

  it.effect("lists unread alerts by app name and counts unread approvals", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        const { owner, journal, tasks } = yield* alerted(fixture)

        yield* requestApproval(tasks.id)
        yield* tick

        const unread = yield* digest(owner)
        assert.include(unread, "journal / ")
        assert.notInclude(unread, journal.id)
        assert.include(yield* overview(owner), "1 unread approval alert.")
      })))

  it.effect("refuses a reply token after the chat is unlinked", () =>
    withReceiver(Date.UTC(2027, 0, 3), (fixture) =>
      Effect.gen(function*() {
        const { owner, token } = yield* alerted(fixture)

        yield* Pairing.unlink(owner)

        assert.strictEqual(yield* route({ ...chatMessage, token, raw: { update_id: 7 } }), "unlinked")
      })))

  it.effect("a photo belongs to its linked worker lease and the file identifier stays with the issuer", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { db, owner: account } = yield* owned
        const token = randomUUID()
        const app = { ...botApp("albums"), credential: sha256Base64Url(token) }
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

  it.effect("reports a bounced guest invitation as rejected", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const db = yield* Database

        const rejected = yield* db.transaction((tx) =>
          invite({ ...guestInvitation, email: "bounce@example.com" }).pipe(asRequest(call(tx)))
        ).pipe(Effect.flatten)

        assert.strictEqual(rejected.delivery, "rejected")
      })))

  it.effect("does not accept a mailed invitation link before its code is verified", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { link, valid } = yield* mailedInvitation(mail)

        assert.lengthOf(link, 43)
        assert.isFalse(yield* valid(link))
      })))

  it.effect("refuses an invitation code that a resend replaced", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { ask, verify } = yield* mailedInvitation(mail)
        yield* ask(now)
        const first = proof(mail.at(-1)!)

        yield* ask(now + 61000)

        assert.deepEqual(yield* verify(first), { verified: false })
      })))

  it.effect("issues a guest invitation once for the current code", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { verify, valid, enrollment, code } = yield* enrolled(mail)

        assert.isTrue(yield* valid(enrollment))
        yield* verify(code).pipe(expectFailure({ _tag: "Missing" }))
      })))

  it.effect("invalidates an issued invitation when the owner cancels it", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { db, invitation, valid, enrollment } = yield* enrolled(mail)

        yield* db.transaction((tx) => invitationAccess("cancel", { id: invitation.id }).pipe(asRequest(call(tx))))

        assert.isFalse(yield* valid(enrollment))
      })))

  // The dispatcher scrubs a revoked link on its next pass, so revoking wakes it instead of waiting for expiry.
  it.effect("wakes the dispatcher when a pending invitation is cancelled and refuses its link", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { db, invitation, ask } = yield* mailedInvitation(mail)
        const sent = mail.length

        const cancelled = yield* wakes(
          db.transaction((tx) => invitationAccess("cancel", { id: invitation.id }).pipe(asRequest(call(tx))))
        )

        assert.include(cancelled, "notifications")
        yield* ask(now).pipe(expectFailure({ _tag: "Missing" }))
        assert.lengthOf(mail, sent)
      })))

  it.effect("scrubs the links and codes of expired invitation challenges", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const { db, ask } = yield* mailedInvitation(mail)
        yield* ask(now)

        yield* TestClock.setTime(now + 3600000)
        yield* tick

        const pending = yield* db.select({ link: challenges.link, code: challenges.code }).from(challenges)
        assert.isTrue(pending.every((item) => item.link === null && item.code === null))
      })))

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
