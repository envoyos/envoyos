import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { outbox } from "@envoyos/events/Schema"
import { digest, overview } from "@envoyos/notifications/Bot"
import { tick } from "@envoyos/notifications/Dispatcher"
import * as Inbox from "@envoyos/notifications/Inbox"
import { save } from "@envoyos/notifications/Preferences"
import { deliveries } from "@envoyos/notifications/Schema"
import { linkStatus, route } from "@envoyos/notifications/TelegramCommands"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { runs } from "@envoyos/workflows/Schema"
import { eq, inArray } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { notify } from "../../src/modules/notifications/Installed.ts"
import { owned, telegramCode, withReceiver } from "../fixtures/NotificationOwner.ts"
import { type receiver, webhook } from "../fixtures/NotificationReceiver.ts"
import { botApp } from "../fixtures/Telegram.ts"
import { Postgres } from "../setup/Postgres.ts"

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

layer(Postgres.layer, { timeout: "90 seconds" })("Telegram commands", (it) => {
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
})
