import type { Unavailable } from "@envoyos/tide-domain/Errors"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { mediaOf, partTexts, textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft, type SkipReason } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"

import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { ReminderId, SuggestionId, UserId } from "@envoyos/tide-domain/Ids"
import { openInX, reminderMessage } from "@envoyos/tide-domain/notifications/Messages"
import { sendableAt } from "@envoyos/tide-domain/notifications/Notification"
import { Reminder } from "@envoyos/tide-domain/plan/Plan"
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm"
import type * as ChatAdapter from "effect/chat/ChatAdapter"
import * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { storedMedia } from "../media/tables.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { reminders } from "../plan/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { Posting } from "../suggestions/Posting.ts"
import { Suggestions } from "../suggestions/Suggestions.ts"

/** Changes made from Telegram are the user's own. */
const BY_OWNER: Origin = { kind: "owner" }

/** A reminder may go this much before its time, so a wake a little early doesn't sleep again. */
const EARLY = Duration.minutes(1)

/**
 * What delivering a reminder did: sent it, found it gone, or found it must wait (quiet hours, a pause) until then.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Delivery =
  | { readonly _tag: "Sent" }
  | { readonly _tag: "Gone" }
  | { readonly _tag: "Later"; readonly at: DateTime.Utc }

/**
 * Reminders of scheduled posts on Telegram: when one may go, sending it with the draft, its images and buttons, and
 * what its buttons do (posted, an hour later, tomorrow, skipped). A reminder is pending until sent; moving or closing
 * its suggestion cancels it (`Suggestions`).
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Reminders extends Context.Service<Reminders, {
  /** A suggestion's reminders, oldest first: each time it was scheduled, and what became of it. */
  readonly ofSuggestion: (userId: UserId, suggestionId: SuggestionId) => Effect.Effect<ReadonlyArray<Reminder>>
  /** When a pending reminder may go, `null` when it no longer will. */
  readonly slot: (userId: UserId, id: ReminderId) => Effect.Effect<DateTime.Utc | null>
  readonly deliver: (userId: UserId, id: ReminderId) => Effect.Effect<Delivery, Unavailable>
  /** A reminder's text and its Open in X link, as sent (without its images); `null` when it isn't theirs. */
  readonly render: (userId: UserId, id: ReminderId) => Effect.Effect<
    { readonly markdown: string; readonly links: ReadonlyArray<ChatUi.Action> } | null
  >
  /** The suggestion of one of the user's reminders, `null` when it isn't theirs. */
  readonly suggestionOf: (userId: UserId, id: ReminderId) => Effect.Effect<SuggestionId | null>
  /** The reminder again later: in an hour, or at its time tomorrow. The time it moved to, `null` when it can't. */
  readonly move: (userId: UserId, id: ReminderId, to: "hour" | "tomorrow") => Effect.Effect<DateTime.Utc | null>
  /** The reminder's draft skipped with a reason; `false` when it can't be. */
  readonly skip: (userId: UserId, id: ReminderId, reason: SkipReason) => Effect.Effect<boolean>
  /** The reminder's draft posted, as the owner says, its post found later; `false` when it can't be. */
  readonly posted: (userId: UserId, id: ReminderId) => Effect.Effect<boolean>
  /** A time as the user's clock reads it: `14:30`, `tomorrow at 09:00`. */
  readonly timeLabel: (userId: UserId, at: DateTime.Utc) => Effect.Effect<string>
}>()("@envoyos/tide-server/Reminders") {
  static readonly layer = Layer.effect(
    Reminders,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const accounts = yield* Accounts
      const settings = yield* UserSettings
      const suggestions = yield* Suggestions
      const posting = yield* Posting
      const notifications = yield* Notifications
      const live = yield* LiveEvents
      const owner = (userId: UserId) => userId as `user_${string}`

      const find = Effect.fnUntraced(function*(userId: UserId, id: ReminderId) {
        const [row] = yield* db.select().from(reminders).where(
          and(eq(reminders.userId, owner(userId)), eq(reminders.id, id as `reminder_${string}`))
        ).pipe(Effect.orDie)
        return row
      })

      const ofSuggestion = Effect.fn("Reminders.ofSuggestion")(function*(userId: UserId, suggestionId: SuggestionId) {
        const rows = yield* db.select().from(reminders).where(and(
          eq(reminders.userId, owner(userId)),
          eq(reminders.suggestionId, suggestionId as `suggestion_${string}`)
        )).orderBy(asc(reminders.createdAt), asc(reminders.id)).pipe(Effect.orDie)
        return rows.map((row) =>
          new Reminder({
            id: row.id as ReminderId,
            suggestionId: row.suggestionId as SuggestionId,
            accountId: row.accountId as Reminder["accountId"],
            at: row.at,
            status: row.status
          })
        )
      })

      const clockOf = Effect.fnUntraced(function*(userId: UserId) {
        const user = yield* settings.get(userId)
        return { timeZone: user.timeZone, quietHours: user.quietHours, pausedUntil: user.notifications.pausedUntil }
      })

      const timeLabel = Effect.fn("Reminders.timeLabel")(function*(userId: UserId, at: DateTime.Utc) {
        const { timeZone } = yield* settings.get(userId)
        const zone = (instant: DateTime.Utc) =>
          Option.getOrElse(
            DateTime.setZoneNamed(instant, timeZone),
            () => DateTime.setZone(instant, DateTime.zoneMakeOffset(0))
          )
        const local = DateTime.toParts(zone(at))
        const today = DateTime.toParts(zone(yield* DateTime.now))
        const time = `${String(local.hour).padStart(2, "0")}:${String(local.minute).padStart(2, "0")}`
        const days = Math.round(
          (Date.UTC(local.year, local.month - 1, local.day) - Date.UTC(today.year, today.month - 1, today.day)) /
            86_400_000
        )
        if (days === 0) return time
        if (days === 1) return `tomorrow at ${time}`
        return `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")} at ${time}`
      })

      const slot = Effect.fn("Reminders.slot")(function*(userId: UserId, id: ReminderId) {
        const reminder = yield* find(userId, id)
        if (reminder === undefined || reminder.status !== "pending") return null
        return sendableAt(yield* clockOf(userId), reminder.at)
      })

      const cancel = (userId: UserId, id: ReminderId) =>
        db.update(reminders).set({ status: "cancelled" }).where(
          and(eq(reminders.userId, owner(userId)), eq(reminders.id, id as `reminder_${string}`))
        ).pipe(Effect.orDie)

      // The draft's confirmed images, read from storage to go with the message (Telegram can't reach the bucket in
      // development, and the chat adapters take bytes).
      const imagesOf = Effect.fnUntraced(function*(userId: UserId, mediaIds: ReadonlyArray<string>) {
        if (mediaIds.length === 0) return []
        const rows = yield* db.select().from(storedMedia).where(and(
          eq(storedMedia.userId, owner(userId)),
          inArray(storedMedia.id, mediaIds as Array<`media_${string}`>),
          isNotNull(storedMedia.confirmedAt)
        )).pipe(Effect.orDie)
        const files: Array<ChatAdapter.File> = []
        for (const [n, row] of rows.entries()) {
          const object = yield* storage.get(row.key).pipe(Effect.orElseSucceed(() => Option.none()))
          if (Option.isSome(object)) {
            files.push({
              name: `image-${n + 1}.${row.contentType.split("/")[1] ?? "png"}`,
              contentType: row.contentType,
              content: object.value.body
            })
          }
        }
        return files
      })

      // The reminder's text and its Open in X link.
      const compose = Effect.fnUntraced(function*(
        userId: UserId,
        at: DateTime.Utc,
        suggestion: Suggestion,
        images: number
      ) {
        const account = yield* accounts.get(userId, suggestion.accountId).pipe(Effect.orDie)
        const draft = effectiveDraft(suggestion)
        const open = openInX({ kind: suggestion.kind, draft, targetPostId: suggestion.targetPostId })
        return {
          markdown: reminderMessage({
            handle: account.handle,
            time: yield* timeLabel(userId, at),
            kind: suggestion.kind,
            text: textOf(draft),
            parts: partTexts(draft),
            why: suggestion.why,
            images
          }),
          links: open === null ? [] : [ChatUi.linkButton({ label: "Open in X", url: open })]
        }
      })

      const deliver = Effect.fn("Reminders.deliver")(function*(userId: UserId, id: ReminderId) {
        const reminder = yield* find(userId, id)
        if (reminder === undefined || reminder.status !== "pending") return { _tag: "Gone" } as const
        const detail = yield* suggestions.get(userId, reminder.suggestionId as SuggestionId).pipe(Effect.option)
        if (Option.isNone(detail) || detail.value.suggestion.status !== "scheduled") {
          yield* cancel(userId, id)
          return { _tag: "Gone" } as const
        }

        const now = yield* DateTime.now
        const at = sendableAt(yield* clockOf(userId), DateTime.max(reminder.at, now))
        if (DateTime.isGreaterThan(at, DateTime.addDuration(now, EARLY))) return { _tag: "Later", at } as const

        const files = yield* imagesOf(userId, mediaOf(effectiveDraft(detail.value.suggestion)))
        const composed = yield* compose(userId, reminder.at, detail.value.suggestion, files.length)
        const outcome = yield* notifications.send(userId, {
          kind: "reminder",
          key: `reminder:${id}`,
          accountId: detail.value.suggestion.accountId,
          markdown: composed.markdown,
          actions: composed.links,
          buttons: [
            { label: "Posted", action: { _tag: "reminderPosted", reminderId: id } },
            { label: "+1 hour", action: { _tag: "reminderLater", reminderId: id } },
            { label: "Tomorrow", action: { _tag: "reminderTomorrow", reminderId: id } },
            { label: "Skip", action: { _tag: "reminderSkip", reminderId: id } }
          ],
          files
        })

        if (outcome._tag === "NotLinked" || outcome._tag === "Held") {
          yield* cancel(userId, id)
          return { _tag: "Gone" } as const
        }
        yield* db.update(reminders).set({ status: "sent" }).where(
          and(eq(reminders.userId, owner(userId)), eq(reminders.id, id as `reminder_${string}`))
        ).pipe(Effect.orDie)
        yield* live.publish(
          userId,
          LiveEvent.cases.ReminderSent.make({
            accountId: detail.value.suggestion.accountId,
            suggestionId: detail.value.suggestion.id,
            reminderId: id
          })
        )
        return { _tag: "Sent" } as const
      })

      const render = Effect.fn("Reminders.render")(function*(userId: UserId, id: ReminderId) {
        const reminder = yield* find(userId, id)
        if (reminder === undefined) return null
        const detail = yield* suggestions.get(userId, reminder.suggestionId as SuggestionId).pipe(Effect.option)
        if (Option.isNone(detail)) return null
        return yield* compose(userId, reminder.at, detail.value.suggestion, 0)
      })

      const suggestionOf = Effect.fn("Reminders.suggestionOf")(function*(userId: UserId, id: ReminderId) {
        const reminder = yield* find(userId, id)
        return reminder === undefined ? null : reminder.suggestionId as SuggestionId
      })

      const move = Effect.fn("Reminders.move")(function*(userId: UserId, id: ReminderId, to: "hour" | "tomorrow") {
        const reminder = yield* find(userId, id)
        if (reminder === undefined) return null
        const now = yield* DateTime.now
        const tomorrow = DateTime.add(reminder.at, { days: 1 })
        const at = to === "hour"
          ? DateTime.addDuration(now, Duration.hours(1))
          : DateTime.isGreaterThan(tomorrow, now)
          ? tomorrow
          : DateTime.add(now, { days: 1 })
        const moved = yield* suggestions.schedule(userId, BY_OWNER, reminder.suggestionId as SuggestionId, at).pipe(
          Effect.option
        )
        return Option.isSome(moved) ? at : null
      })

      const skip = Effect.fn("Reminders.skip")(
        function*(userId: UserId, id: ReminderId, reason: SkipReason) {
          const reminder = yield* find(userId, id)
          if (reminder === undefined) return false
          const skipped = yield* suggestions.skip(
            userId,
            BY_OWNER,
            reminder.suggestionId as SuggestionId,
            [reason],
            undefined
          ).pipe(Effect.option)
          return Option.isSome(skipped)
        }
      )

      const posted = Effect.fn("Reminders.posted")(function*(userId: UserId, id: ReminderId) {
        const reminder = yield* find(userId, id)
        if (reminder === undefined) return false
        const done = yield* posting.post(userId, BY_OWNER, reminder.suggestionId as SuggestionId, {
          postId: null,
          postedAt: null,
          match: { by: "owner", similarity: null, confidence: "sure" }
        }).pipe(Effect.option)
        return Option.isSome(done)
      })

      return Reminders.of({ ofSuggestion, slot, deliver, render, suggestionOf, move, skip, posted, timeLabel })
    })
  )
}
