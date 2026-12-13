import type { UserId } from "@envoyos/tide-domain/Ids"
import {
  briefMessage,
  captureNudgeMessage,
  milestoneMessage,
  postUrl
} from "@envoyos/tide-domain/notifications/Messages"
import { hasPassed } from "@envoyos/tide-domain/notifications/Notification"
import { dayOf } from "@envoyos/tide-domain/plan/Plan"
import { median } from "@envoyos/tide-domain/results/Median"
import { morningBriefMessage, proposalsMessage } from "@envoyos/tide-domain/telegram/Messages"
import { and, count, eq, lt, min, sql } from "drizzle-orm"
import * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { AccountOverviews } from "../accounts/AccountOverviews.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { MorningBrief } from "../brief/MorningBrief.ts"
import { memory } from "../memory/tables.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { PeopleStats } from "../people/PeopleStats.ts"
import { Results } from "../results/Results.ts"
import { UserSettings } from "../settings/UserSettings.ts"

/** A post is a milestone past this many times the account's median impressions a day in. */
const MILESTONE_FACTOR = 2

/** The capture nudge waits for the evening, when a day without a capture is a day without one. */
const NUDGE_AFTER = "18:00"

/** Analytics older than this are stale. */
const ANALYTICS_STALE = Duration.days(7)

const open = (url: string, label = "Open post") => [ChatUi.linkButton({ label, url })]

/**
 * The alerts, each for one user: what is new since the last look, sent through `Notifications` (which keeps them to
 * quiet hours, switches and caps, and sends each key once). Each returns how many it sent.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Alerts extends Context.Service<Alerts, {
  /** The morning brief, once the user's clock passes their brief time. */
  readonly brief: (userId: UserId) => Effect.Effect<number>
  /** Weekly reminder of proposals waiting for more than three days. */
  readonly proposals: (userId: UserId) => Effect.Effect<number>
  /** The user's own posts past twice their account's median impressions a day in. */
  readonly milestones: (userId: UserId) => Effect.Effect<number>
  /** In the evening: accounts not captured today, or with week-old analytics. */
  readonly captureNudge: (userId: UserId) => Effect.Effect<number>
}>()("@envoyos/tide-server/Alerts") {
  static readonly layer = Layer.effect(
    Alerts,
    Effect.gen(function*() {
      const accounts = yield* Accounts
      const overviews = yield* AccountOverviews
      const results = yield* Results
      const morning = yield* MorningBrief
      const stats = yield* PeopleStats
      const db = yield* Database
      const settings = yield* UserSettings
      const notifications = yield* Notifications

      const sent = (outcome: { readonly _tag: string }): number => outcome._tag === "Sent" ? 1 : 0
      // Telegram down: this run sends nothing more for the user; the next run tries again.
      const sendAll = (userId: UserId, messages: ReadonlyArray<Parameters<typeof notifications.send>[1]>) =>
        Effect.forEach(messages, (message) => Effect.map(notifications.send(userId, message), sent)).pipe(
          Effect.map((counts) => counts.reduce((a, b) => a + b, 0)),
          Effect.catchTag("Unavailable", () => Effect.succeed(0))
        )

      const brief = Effect.fn("Alerts.brief")(function*(userId: UserId) {
        const user = yield* settings.get(userId)
        const now = yield* DateTime.now
        if (!hasPassed(now, user.timeZone, user.notifications.briefAt)) return 0
        const day = dayOf(now.epochMilliseconds, user.timeZone)
        if (yield* notifications.wasSent(userId, `brief:${day}`)) return 0
        const mine = yield* accounts.list(userId)
        if (mine.length === 0) return 0
        const parts = yield* Effect.forEach(mine, (account) =>
          morning.facts(userId, account.id, day).pipe(
            Effect.map((facts) => ({
              text: facts.text,
              markdown: briefMessage(account.handle, facts.text ? { ...facts, lastCycle: null } : facts)
            })),
            Effect.orDie
          ))
        const waiting = yield* stats.waiting(userId, { pageSize: Number.MAX_SAFE_INTEGER }).pipe(Effect.orDie)
        const handles = new Map(mine.map(({ id, handle }) => [id, handle]))
        const recipients = new Set<string>()
        const replies = waiting.items.filter(({ accountId, person }) => {
          if (!handles.has(accountId)) return false
          const key = person.handle.toLowerCase()
          if (recipients.has(key)) return false
          recipients.add(key)
          return true
        })
        return yield* sendAll(userId, [{
          kind: "brief",
          key: `brief:${day}`,
          accountId: null,
          markdown: morningBriefMessage({
            text: parts[0]?.text ?? null,
            accounts: parts.map((part) => part.markdown),
            waiting: replies.length
          }),
          buttons: [
            { label: "Ask", action: { _tag: "briefAsk" } },
            ...replies.slice(0, 3).map(({ accountId, person, post }) => ({
              label: `Reply to @${person.handle} as @${handles.get(accountId)}`,
              action: { _tag: "briefReply" as const, accountId, postId: post.post.id }
            }))
          ]
        }])
      })

      const proposals = Effect.fn("Alerts.proposals")(function*(userId: UserId) {
        const { timeZone } = yield* settings.get(userId)
        const now = yield* DateTime.now
        const local = DateTime.makeZonedUnsafe(now, { timeZone })
        if (DateTime.toParts(local).weekDay !== 0 || !hasPassed(now, timeZone, "10:00")) return 0

        const day = dayOf(now.epochMilliseconds, timeZone)
        const [row] = yield* db.select({
          count: count(),
          oldest: min(memory.updatedAt),
          week: sql<string>`to_char(${day}::date, 'IYYY-"W"IW')`
        }).from(memory).where(and(
          eq(memory.userId, userId as `user_${string}`),
          eq(memory.status, "proposed"),
          lt(memory.updatedAt, DateTime.subtract(now, { days: 3 }))
        )).pipe(Effect.orDie)
        if (row?.oldest == null) return 0
        return yield* sendAll(userId, [{
          kind: "proposals",
          key: `proposals:${row.week}`,
          accountId: null,
          markdown: proposalsMessage({
            count: row.count,
            oldestDays: Math.floor(Duration.toDays(DateTime.distance(row.oldest, now)))
          })
        }])
      })

      const milestones = Effect.fn("Alerts.milestones")(function*(userId: UserId) {
        const now = yield* DateTime.now
        let total = 0
        for (const account of yield* accounts.list(userId)) {
          const page = yield* results.posts(userId, {
            account: account.id,
            since: DateTime.subtract(now, { days: 30 }),
            pageSize: 100
          }).pipe(Effect.orDie)
          const usual = median(
            page.items.flatMap((result) => result.after24h === null ? [] : [result.after24h.impressions])
          )
          if (usual === null || usual === 0) continue
          const messages = page.items.filter((result) =>
            result.after24h !== null && result.after24h.impressions >= usual * MILESTONE_FACTOR &&
            DateTime.isGreaterThan(result.card.post.createdAt, DateTime.subtract(now, { days: 3 }))
          ).map((result) => ({
            kind: "milestone" as const,
            key: `milestone:${result.card.post.id}`,
            accountId: account.id,
            markdown: milestoneMessage({
              account: account.handle,
              text: result.card.post.text,
              impressions: result.after24h!.impressions,
              median: Math.round(usual)
            }),
            actions: open(postUrl(result.card.post.id))
          }))
          total += yield* sendAll(userId, messages)
        }
        return total
      })

      const captureNudge = Effect.fn("Alerts.captureNudge")(function*(userId: UserId) {
        const user = yield* settings.get(userId)
        const now = yield* DateTime.now
        if (!hasPassed(now, user.timeZone, NUDGE_AFTER)) return 0
        const day = dayOf(now.epochMilliseconds, user.timeZone)
        const all = yield* overviews.list(userId)
        const notCaptured = all.filter((overview) =>
          overview.lastCaptureAt === null || dayOf(overview.lastCaptureAt.epochMilliseconds, user.timeZone) !== day
        ).map((overview) => overview.account.handle)
        const staleAnalytics = all.filter((overview) =>
          overview.analyticsAt !== null &&
          DateTime.isLessThan(overview.analyticsAt, DateTime.subtractDuration(now, ANALYTICS_STALE))
        ).map((overview) => overview.account.handle)
        if (notCaptured.length === 0 && staleAnalytics.length === 0) return 0
        return yield* sendAll(userId, [{
          kind: "captureNudge",
          key: `captureNudge:${day}`,
          accountId: null,
          markdown: captureNudgeMessage({ notCaptured, staleAnalytics })
        }])
      })

      return Alerts.of({ brief, proposals, milestones, captureNudge })
    })
  )
}
