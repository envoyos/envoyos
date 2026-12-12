// The expiry sweep reads every user's rows: tests here give only explicit short expiries to what they sweep, and move
// the clock by hours, so no other file's suggestions come due.
import { assert, describe, layer } from "@effect/vitest"
import { Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { DeviceId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { SuggestionInput } from "@envoyos/tide-domain/suggestions/Suggestion"
import { and, eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { reminders } from "../../../../src/modules/plan/tables.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = { kind: "owner" } as const
const CYCLE = { kind: "cycle", deviceId: "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId } as const
const TARGET = "2130361566247735634" as XPostId
const AUTHOR = "2024211" as XUserId
const SAVE = { dryRun: false }

layer(TestFeatures)("Suggestions", (it) => {
  describe("create", () => {
    it.effect("a reply to a post made 3 hours ago: proposed, expiring 24 hours after it, its author and age kept", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const now = yield* DateTime.now
        yield* savePosts(user.id, [
          plainPost({
            id: TARGET,
            authorId: AUTHOR,
            createdAt: DateTime.subtractDuration(now, Duration.hours(3)),
            counts: { views: 900, likes: 30, replies: 41, reposts: 2, quotes: 1, bookmarks: 4 }
          })
        ])

        const made = yield* lifecycle.create(user.id, CYCLE, {
          account: account.id,
          kind: "reply",
          draft: { kind: "reply", angle: "Typed errors show every failure in the signature" },
          targetPostId: TARGET
        }, SAVE)
        const detail = yield* lifecycle.get(user.id, made.suggestion.id)

        assert.deepStrictEqual(
          [
            made.saved,
            made.suggestion.status,
            made.suggestion.priority,
            made.suggestion.targetAuthorId,
            DateTime.formatIso(made.suggestion.expiresAt),
            made.related.targetAge,
            made.related.targetReplies
          ],
          [true, "proposed", "today", AUTHOR, "1970-01-01T21:00:00.000Z", "3h", 41]
        )
        assert.deepStrictEqual(detail.events.map((event) => [event.by, event.data]), [[CYCLE, {
          kind: "created",
          draft: { kind: "reply", angle: "Typed errors show every failure in the signature" }
        }]])
      }))

    it.effect("a dry run of a post like an open one on another account: related names it, nothing written", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const one = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const two = yield* (yield* Accounts).create(user.id, accountInput("namera_ai"))
        const open = yield* lifecycle.create(user.id, CYCLE, {
          account: two.id,
          kind: "post",
          draft: { kind: "post", text: "Typed errors made our retries boring in the best way" }
        }, SAVE)

        const dry = yield* lifecycle.create(
          user.id,
          CYCLE,
          {
            account: one.id,
            kind: "post",
            draft: { kind: "post", text: "Typed errors made our retries boring in the best way possible" }
          },
          { dryRun: true }
        )
        const listed = yield* lifecycle.list(user.id, { account: one.id })
        const error = yield* lifecycle.get(user.id, dry.suggestion.id).pipe(Effect.flip)

        assert.deepStrictEqual(
          [dry.saved, dry.related.similarOpen],
          [false, [{
            id: open.suggestion.id,
            kind: "post",
            accountId: two.id,
            similarity: 0.9
          }]]
        )
        assert.deepStrictEqual(
          [listed.items, error],
          [[], new NotFound({ resource: "suggestion", id: dry.suggestion.id })]
        )
      }))

    it.effect("a second reply to one post on one account: Conflict openTarget with the first's id; another account: made", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const one = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const two = yield* (yield* Accounts).create(user.id, accountInput("namera_ai"))
        yield* savePosts(user.id, [plainPost({ id: TARGET, createdAt: yield* DateTime.now })])
        const reply = (account: typeof one.id): SuggestionInput => ({
          account,
          kind: "reply",
          draft: { kind: "reply", angle: "Ask how they test it" },
          targetPostId: TARGET
        })
        const first = yield* lifecycle.create(user.id, CYCLE, reply(one.id), SAVE)

        const error = yield* lifecycle.create(user.id, CYCLE, reply(one.id), SAVE).pipe(Effect.flip)
        const other = yield* lifecycle.create(user.id, CYCLE, reply(two.id), SAVE)

        assert.deepStrictEqual(error, new Conflict({ reason: "openTarget", existingId: first.suggestion.id }))
        assert.strictEqual(other.saved, true)
      }))

    it.effect("a reply to a post never captured: NotFound post", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))

        const error = yield* (yield* Suggestions).create(user.id, CYCLE, {
          account: account.id,
          kind: "reply",
          draft: { kind: "reply", angle: "Ask how" },
          targetPostId: TARGET
        }, SAVE).pipe(Effect.flip)

        assert.deepStrictEqual(error, new NotFound({ resource: "post", id: TARGET }))
      }))

    it.effect("a reply to a post made 30 hours ago, with no expiresAt: InvalidRequest expiresAt", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        yield* savePosts(user.id, [
          plainPost({ id: TARGET, createdAt: DateTime.subtractDuration(yield* DateTime.now, Duration.hours(30)) })
        ])

        const error = yield* (yield* Suggestions).create(user.id, CYCLE, {
          account: account.id,
          kind: "reply",
          draft: { kind: "reply", angle: "Ask how" },
          targetPostId: TARGET
        }, SAVE).pipe(Effect.flip)

        assert.deepStrictEqual(error, new InvalidRequest({ field: "expiresAt", problem: "outOfRange" }))
      }))

    it.effect("for another user's account: NotFound", () =>
      Effect.gen(function*() {
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        const account = yield* (yield* Accounts).create(owner.user.id, accountInput("envoy1084"))

        const error = yield* (yield* Suggestions).create(other.user.id, ME, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Mine" }
        }, SAVE).pipe(Effect.flip)

        assert.strictEqual(error._tag, "NotFound")
      }))
  })

  describe("moves", () => {
    it.effect("kept, edited by the owner, scheduled, unscheduled: each an event, the owner's draft beside", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const { suggestion } = yield* lifecycle.create(user.id, CYCLE, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Draft one" }
        }, SAVE)
        const at = DateTime.addDuration(yield* DateTime.now, Duration.days(1))

        yield* lifecycle.keep(user.id, ME, suggestion.id)
        const edited = yield* lifecycle.edit(user.id, ME, suggestion.id, { kind: "post", text: "My own words" })
        yield* lifecycle.schedule(user.id, ME, suggestion.id, at)
        const back = yield* lifecycle.unschedule(user.id, ME, suggestion.id)
        const detail = yield* lifecycle.get(user.id, suggestion.id)

        assert.deepStrictEqual(
          [edited.draft, edited.yourDraft, back.status, back.scheduledAt],
          [{ kind: "post", text: "Draft one" }, { kind: "post", text: "My own words" }, "kept", null]
        )
        assert.deepStrictEqual(detail.events.map((event) => event.data), [
          { kind: "created", draft: { kind: "post", text: "Draft one" } },
          { kind: "kept" },
          {
            kind: "edited",
            before: { kind: "post", text: "Draft one" },
            after: { kind: "post", text: "My own words" }
          },
          { kind: "scheduled", at },
          { kind: "unscheduled" }
        ])
      }))

    it.effect("the owner's edit back to the author's draft: their version cleared", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const { suggestion } = yield* lifecycle.create(user.id, CYCLE, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Draft one" }
        }, SAVE)
        yield* lifecycle.edit(user.id, ME, suggestion.id, { kind: "post", text: "Mine" })

        const back = yield* lifecycle.edit(user.id, ME, suggestion.id, { kind: "post", text: "Draft one" })

        assert.strictEqual(back.yourDraft, null)
      }))

    it.effect("the cycle revising its proposal: the draft changed, the event holding only what changed", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const { suggestion } = yield* lifecycle.create(user.id, CYCLE, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Draft one" },
          why: "A slow week"
        }, SAVE)

        const revised = yield* lifecycle.update(user.id, CYCLE, suggestion.id, {
          draft: { kind: "post", text: "Draft two" },
          why: "A slow week"
        })
        const { events } = yield* lifecycle.get(user.id, suggestion.id)

        assert.deepStrictEqual(
          [revised.status, revised.draft, events.at(-1)?.data],
          ["proposed", {
            kind: "post",
            text: "Draft two"
          }, {
            kind: "updated",
            before: { draft: { kind: "post", text: "Draft one" } },
            after: { draft: { kind: "post", text: "Draft two" } }
          }]
        )
      }))

    it.effect("the cycle revising after the owner edited: Conflict editedByOwner", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const { suggestion } = yield* lifecycle.create(user.id, CYCLE, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Draft one" }
        }, SAVE)
        yield* lifecycle.edit(user.id, ME, suggestion.id, { kind: "post", text: "Mine" })

        const error = yield* lifecycle.update(user.id, CYCLE, suggestion.id, { draft: { kind: "post", text: "Two" } })
          .pipe(Effect.flip)

        assert.deepStrictEqual(error, new Conflict({ reason: "editedByOwner" }))
      }))

    it.effect("scheduled: a pending reminder; skipped: the reminder cancelled", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const db = yield* Database
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const { suggestion } = yield* lifecycle.create(user.id, ME, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "A post" }
        }, SAVE)
        yield* lifecycle.schedule(
          user.id,
          ME,
          suggestion.id,
          DateTime.addDuration(yield* DateTime.now, Duration.hours(3))
        )
        const reminderOf = db.select({ status: reminders.status }).from(reminders).where(and(
          eq(reminders.userId, user.id as `user_${string}`),
          eq(reminders.suggestionId, suggestion.id as `suggestion_${string}`)
        ))
        const before = yield* reminderOf

        yield* lifecycle.skip(user.id, ME, suggestion.id, ["notNow"], "Not this week")
        const after = yield* reminderOf

        assert.deepStrictEqual(
          [before.map((row) => row.status), after.map((row) => row.status)],
          [["pending"], ["cancelled"]]
        )
      }))

    it.effect("scheduled again at another time: one pending reminder, at the new time", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const db = yield* Database
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const { suggestion } = yield* lifecycle.create(user.id, ME, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "A post" }
        }, SAVE)
        const now = yield* DateTime.now
        yield* lifecycle.schedule(user.id, ME, suggestion.id, DateTime.addDuration(now, Duration.hours(3)))

        yield* lifecycle.schedule(user.id, ME, suggestion.id, DateTime.addDuration(now, Duration.hours(5)))
        const pending = yield* db.select({ at: reminders.at }).from(reminders).where(and(
          eq(reminders.userId, user.id as `user_${string}`),
          eq(reminders.suggestionId, suggestion.id as `suggestion_${string}`),
          eq(reminders.status, "pending")
        ))

        assert.deepStrictEqual(pending.map((row) => row.at.epochMilliseconds), [
          DateTime.addDuration(now, Duration.hours(5)).epochMilliseconds
        ])
      }))

    it.effect("a post scheduled an hour after another of the account's: scheduled, with a warning", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        // The test clock starts at midnight UTC, inside the default quiet hours.
        yield* (yield* UserSettings).update(user.id, { quietHours: null })
        const at = DateTime.addDuration(yield* DateTime.now, Duration.days(1))
        const post = (text: string): SuggestionInput => ({
          account: account.id,
          kind: "post",
          draft: { kind: "post", text }
        })
        const first = yield* lifecycle.create(user.id, ME, post("First"), SAVE)
        const second = yield* lifecycle.create(user.id, ME, post("Second"), SAVE)
        yield* lifecycle.schedule(user.id, ME, first.suggestion.id, at)

        const scheduled = yield* lifecycle.schedule(
          user.id,
          ME,
          second.suggestion.id,
          DateTime.addDuration(at, Duration.hours(1))
        )

        assert.deepStrictEqual(
          [scheduled.suggestion.status, scheduled.warnings.map((warning) => warning.rule)],
          ["scheduled", ["tooClose"]]
        )
      }))

    it.effect("restored 6 days after a skip: proposed; 8 days after: Conflict restoreWindowPassed", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const post = { account: account.id, kind: "post", draft: { kind: "post", text: "A post" } } as const
        const soon = yield* lifecycle.create(user.id, CYCLE, post, SAVE)
        const late = yield* lifecycle.create(user.id, CYCLE, post, SAVE)
        yield* lifecycle.skip(user.id, ME, soon.suggestion.id, ["notNow"], undefined)
        yield* lifecycle.skip(user.id, ME, late.suggestion.id, ["notNow"], undefined)

        yield* TestClock.adjust(Duration.days(6))
        const restored = yield* lifecycle.restore(user.id, ME, soon.suggestion.id)
        yield* TestClock.adjust(Duration.days(2))
        const error = yield* lifecycle.restore(user.id, ME, late.suggestion.id).pipe(Effect.flip)

        assert.deepStrictEqual([restored.status, error], ["proposed", new Conflict({ reason: "restoreWindowPassed" })])
      }))

    it.effect("another user's suggestion: NotFound for every move", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        const account = yield* (yield* Accounts).create(owner.user.id, accountInput("envoy1084"))
        const { suggestion } = yield* lifecycle.create(owner.user.id, ME, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Mine" }
        }, SAVE)
        const notFound = new NotFound({ resource: "suggestion", id: suggestion.id })

        const errors = yield* Effect.all([
          lifecycle.get(other.user.id, suggestion.id).pipe(Effect.flip),
          lifecycle.keep(other.user.id, ME, suggestion.id).pipe(Effect.flip),
          lifecycle.edit(other.user.id, ME, suggestion.id, { kind: "post", text: "Theirs" }).pipe(Effect.flip),
          lifecycle.skip(other.user.id, ME, suggestion.id, ["other"], undefined).pipe(Effect.flip)
        ])

        assert.deepStrictEqual(errors, [notFound, notFound, notFound, notFound])
      }))
  })

  describe("list", () => {
    it.effect("by status: only those, the newest first", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const post = { account: account.id, kind: "post", draft: { kind: "post", text: "A post" } } as const
        const first = yield* lifecycle.create(user.id, ME, post, SAVE)
        yield* TestClock.adjust(Duration.seconds(1))
        const second = yield* lifecycle.create(user.id, ME, post, SAVE)
        yield* TestClock.adjust(Duration.seconds(1))
        const skipped = yield* lifecycle.create(user.id, ME, post, SAVE)
        yield* lifecycle.skip(user.id, ME, skipped.suggestion.id, ["other"], undefined)

        const page = yield* lifecycle.list(user.id, { account: account.id, statuses: ["proposed"] })

        assert.deepStrictEqual(page.items.map((suggestion) => suggestion.id), [
          second.suggestion.id,
          first.suggestion.id
        ])
      }))

    it.effect("one a page: the next page holds the next one", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const post = { account: account.id, kind: "post", draft: { kind: "post", text: "A post" } } as const
        const first = yield* lifecycle.create(user.id, ME, post, SAVE)
        yield* TestClock.adjust(Duration.seconds(1))
        const second = yield* lifecycle.create(user.id, ME, post, SAVE)

        const one = yield* lifecycle.list(user.id, { account: account.id, pageSize: 1 })
        const two = yield* lifecycle.list(user.id, { account: account.id, pageSize: 1, pageToken: one.nextPageToken! })

        assert.deepStrictEqual(
          [one.items[0]?.id, two.items[0]?.id, two.nextPageToken],
          [second.suggestion.id, first.suggestion.id, null]
        )
      }))
  })

  describe("expire", () => {
    it.effect("a kept post past its time: expired by the server; a skipped one: left skipped", () =>
      Effect.gen(function*() {
        // The sweep reads every user's rows; before the epoch, no other test's suggestion can be due.
        yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe("1969-01-01T00:00:00Z")))
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const post = {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "A post" },
          expiresAt: DateTime.addDuration(yield* DateTime.now, Duration.hours(1))
        } as const
        const kept = yield* lifecycle.create(user.id, CYCLE, post, SAVE)
        const skipped = yield* lifecycle.create(user.id, CYCLE, post, SAVE)
        yield* lifecycle.keep(user.id, ME, kept.suggestion.id)
        yield* lifecycle.skip(user.id, ME, skipped.suggestion.id, ["notNow"], undefined)

        yield* TestClock.adjust(Duration.hours(2))
        yield* lifecycle.expire
        const expired = yield* lifecycle.get(user.id, kept.suggestion.id)
        const left = yield* lifecycle.get(user.id, skipped.suggestion.id)

        assert.deepStrictEqual(
          [expired.suggestion.status, expired.events.at(-1)?.by, left.suggestion.status],
          ["expired", { kind: "server", reason: "expiry" }, "skipped"]
        )
      }))
  })
})
