import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import * as Channels from "@envoyos/notifications/Channels"
import { tick } from "@envoyos/notifications/Dispatcher"
import * as Inbox from "@envoyos/notifications/Inbox"
import { rulesFor, save } from "@envoyos/notifications/Preferences"
import { deliveries, inbox, occurrences, preferences } from "@envoyos/notifications/Schema"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { eq, sql } from "drizzle-orm"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { createECDH, randomBytes, randomUUID } from "node:crypto"

import { recordRecovery } from "../../src/modules/recovery/Alerts.ts"
import { now, origin, type Owned, owned, proof, telegramCode, withReceiver } from "../fixtures/NotificationOwner.ts"
import type { receiver } from "../fixtures/NotificationReceiver.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const telegramOwner = OwnerId.make(randomUUID())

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

const pushDevice = Effect.fnUntraced(function*({ db, request }: Owned, endpoint: string) {
  return yield* db.transaction((tx) =>
    Channels.register({
      label: "Browser",
      destination: {
        kind: "push",
        device: "phone",
        endpoint,
        keys: {
          p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
          auth: randomBytes(16).toString("base64url")
        }
      }
    }, origin).pipe(asRequest(request(tx)))
  ).pipe(Effect.flatten)
})

const immediately = (channels: ReadonlyArray<"email" | "push">) => ({
  app: "*",
  category: "*",
  rule: { timezone: "UTC", channels, urgentBypass: false }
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

layer(Postgres.layer, { timeout: "90 seconds" })("Notification inbox", (it) => {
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
        assert.include(mail[1], "2 new notifications")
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

  it.effect("sends the alerts ready for a channel as one message", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const context = yield* owned
        const { db, owner } = context

        yield* verifiedEmail(context, mail)
        yield* db.transaction((tx) => save(tx, owner, immediately(["email"])))

        for (const dedupe of ["one", "two", "three", "four", "five"]) {
          yield* db.transaction((tx) => Inbox.send(tx, owner, { ...privateMessage, group: dedupe, dedupe }))
        }

        yield* tick

        assert.lengthOf(mail, 2)
        assert.include(mail[1], "5 new notifications")
      })))

  it.effect("disables a push device whose push service refuses the server's key and tells the owner", () =>
    withReceiver(now, () =>
      Effect.gen(function*() {
        const context = yield* owned
        const { db, owner } = context

        // The receiver answers 403 for this push service, as one does after the VAPID key changes.
        const device = yield* pushDevice(context, "https://updates.push.services.mozilla.com/wpush/v2/old-key")
        yield* db.transaction((tx) => save(tx, owner, immediately(["push"])))
        yield* db.transaction((tx) => Inbox.send(tx, owner, { ...privateMessage, dedupe: "after-rotation" }))

        yield* tick

        const channel = (yield* Channels.list(owner)).find((row) => row.id === device.id)
        const [notice] = yield* Inbox.list(owner, { category: "notifications" })

        assert.isNotNull(channel?.disabled)
        assert.strictEqual(notice?.content.title, "Push stopped on Browser")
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
        assert.strictEqual((yield* Inbox.unread(owner, "test")).count, 1)
        assert.strictEqual((yield* Inbox.unread(owner, "mute")).count, 1)
      })))

  it.effect("fails typed on a stored rule or alert that no longer decodes, and fails only that alert's send", () =>
    withReceiver(now, ({ mail }) =>
      Effect.gen(function*() {
        const context = yield* owned
        const { db, owner } = context

        yield* verifiedEmail(context, mail)
        yield* db.transaction((tx) => save(tx, owner, immediately(["email"])))
        const sent = yield* db.transaction((tx) => Inbox.send(tx, owner, { ...privateMessage, dedupe: "stored" }))

        yield* db.update(occurrences).set({ content: sql`'{"app":"alpha"}'::jsonb` })
          .where(eq(occurrences.id, sent.occurrence))
        yield* db.update(inbox).set({ content: sql`'{"app":"alpha"}'::jsonb` }).where(eq(inbox.id, sent.id))
        yield* tick

        const [delivery] = yield* db.select().from(deliveries).where(eq(deliveries.occurrence, sent.occurrence))
        const listed = yield* Effect.flip(Inbox.list(owner))

        yield* db.update(preferences).set({ rule: sql`'{"channels":"email"}'::jsonb` }).where(
          eq(preferences.owner, owner)
        )
        const rules = yield* Effect.flip(db.transaction((tx) => rulesFor(tx, owner)))

        assert.strictEqual(delivery.state, "failed")
        assert.lengthOf(mail, 1)
        assert.strictEqual(listed._tag, "SchemaError")
        assert.strictEqual(rules._tag, "SchemaError")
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
})
