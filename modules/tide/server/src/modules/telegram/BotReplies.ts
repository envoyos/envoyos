import { progressLine } from "@envoyos/tide-domain/cadence/Cadence"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { JOBS } from "@envoyos/tide-domain/models/Jobs"
import { pausedMessage } from "@envoyos/tide-domain/notifications/Messages"
import { OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { homeMessage, memoryMessage, spendMessage, waitingMessage } from "@envoyos/tide-domain/telegram/Messages"
import { and, count, eq, inArray } from "drizzle-orm"
import * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { Spend } from "../ai/Spend.ts"
import { Memory } from "../memory/Memory.ts"
import { memory } from "../memory/tables.ts"
import { PeopleStats } from "../people/PeopleStats.ts"
import { Reminders } from "../reminders/Reminders.ts"
import { Progress } from "../results/Progress.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { suggestions } from "../suggestions/tables.ts"
import { ReplyWindows } from "../windows/ReplyWindows.ts"
import { TelegramActions } from "./TelegramActions.ts"

interface Reply {
  readonly markdown: string
  readonly actions?: ReadonlyArray<ChatUi.Action>
}

/**
 * The linked owner's commands. Buttons are minted only for the entries shown.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class BotReplies extends Context.Service<BotReplies, {
  readonly home: (userId: UserId) => Effect.Effect<Reply>
  readonly waiting: (userId: UserId) => Effect.Effect<Reply>
  readonly memory: (userId: UserId) => Effect.Effect<Reply>
  readonly spend: (userId: UserId) => Effect.Effect<Reply>
  readonly pause: (userId: UserId, duration: Duration.Duration | "off") => Effect.Effect<Reply>
}>()("@envoyos/tide-server/BotReplies") {
  static readonly layer = Layer.effect(
    BotReplies,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const people = yield* PeopleStats
      const progress = yield* Progress
      const windows = yield* ReplyWindows
      const settings = yield* UserSettings
      const reminders = yield* Reminders
      const entries = yield* Memory
      const costs = yield* Spend
      const buttons = yield* TelegramActions
      const { publicOrigin } = yield* AppConfig
      const owner = (userId: UserId) => userId as `user_${string}`

      // Waiting is ranked by circle in Suggestions. Telegram needs the oldest across all circles and an exact count.
      const allWaiting = (userId: UserId) =>
        people.waiting(userId, { pageSize: Number.MAX_SAFE_INTEGER }).pipe(
          Effect.map((page) => page.items),
          Effect.orDie
        )

      const home = Effect.fn("BotReplies.home")(function*(userId: UserId) {
        const [mine, done, waiting, openWindows, open] = yield* Effect.all([
          accounts.list(userId),
          progress.list(userId, {}).pipe(Effect.orDie),
          allWaiting(userId),
          windows.list(userId, {}).pipe(Effect.orDie),
          db.select({ account: suggestions.accountId, total: count() }).from(suggestions).where(and(
            eq(suggestions.userId, owner(userId)),
            inArray(suggestions.status, [...OpenStatus.literals])
          )).groupBy(suggestions.accountId).pipe(Effect.orDie)
        ], { concurrency: 5 })
        const markdown = homeMessage(mine.map((account) => {
          const today = done.find((row) => row.accountId === account.id)?.progress
          return {
            account: account.handle,
            open: open.find((row) => row.account === account.id)?.total ?? 0,
            waiting: waiting.filter((row) => row.accountId === account.id).length,
            windows: openWindows.filter((row) => row.accountId === account.id).length,
            progress: today == null ? null : progressLine(account.handle, today)
          }
        }))
        return {
          markdown,
          actions: [ChatUi.linkButton({ label: "Open Suggestions", url: publicOrigin + "/suggestions" })]
        }
      })

      const waiting = Effect.fn("BotReplies.waiting")(function*(userId: UserId) {
        const mine = yield* accounts.list(userId)
        const all = yield* allWaiting(userId)
        const shown = all.toSorted((a, b) => a.waitingSince.epochMilliseconds - b.waitingSince.epochMilliseconds).slice(
          0,
          10
        )
        const now = yield* DateTime.now
        const markdown = waitingMessage(
          shown.map((row) => ({
            person: row.person.handle,
            account: mine.find((a) => a.id === row.accountId)?.handle ?? "?",
            days: Math.floor((now.epochMilliseconds - row.waitingSince.epochMilliseconds) / 86_400_000)
          })),
          all.length - shown.length
        )
        const actions = yield* Effect.forEach(shown, (row, i) =>
          buttons.button(userId, {
            _tag: "briefReply",
            accountId: row.accountId,
            postId: row.post.post.id
          }, `${i + 1}. Reply to @${row.person.handle}`))
        return { markdown, actions }
      })

      const proposals = Effect.fn("BotReplies.memory")(function*(userId: UserId) {
        const { items } = yield* entries.list(userId, { statuses: ["proposed"], pageSize: 5 }).pipe(Effect.orDie)
        const [row] = yield* db.select({ total: count() }).from(memory).where(and(
          eq(memory.userId, owner(userId)),
          eq(memory.status, "proposed")
        )).pipe(Effect.orDie)
        const actions: Array<ChatUi.Action> = []
        for (const [i, entry] of items.entries()) {
          actions.push(yield* buttons.button(userId, { _tag: "memoryAccept", memoryId: entry.id }, `Accept ${i + 1}`))
          actions.push(yield* buttons.button(userId, { _tag: "memoryReject", memoryId: entry.id }, `Reject ${i + 1}`))
        }
        actions.push(ChatUi.linkButton({ label: "Open Memory", url: publicOrigin + "/settings/memory" }))
        return {
          markdown: memoryMessage(items.map((item) => item.text), Math.max(0, (row?.total ?? 0) - items.length)),
          actions
        }
      })

      const spend = Effect.fn("BotReplies.spend")(function*(userId: UserId) {
        const { day, month } = yield* costs.status(userId)
        const jobs = new Map<string, number>()
        for (const row of yield* costs.history(userId, 1)) {
          const label = JOBS[row.job].label
          jobs.set(label, (jobs.get(label) ?? 0) + row.costMicros)
        }
        return {
          markdown: spendMessage({
            day: { spent: day.spentMicros, cap: day.capMicros },
            month: { spent: month.spentMicros, cap: month.capMicros },
            jobs: [...jobs].map(([label, spent]) => ({ label, spent })).sort((a, b) => b.spent - a.spent)
          })
        }
      })

      const pause = Effect.fn("BotReplies.pause")(function*(userId: UserId, duration: Duration.Duration | "off") {
        const current = yield* settings.get(userId)
        const pausedUntil = duration === "off" ? null : DateTime.addDuration(yield* DateTime.now, duration)
        yield* settings.update(userId, { notifications: { ...current.notifications, pausedUntil } }).pipe(Effect.orDie)
        return {
          markdown: pausedMessage(pausedUntil === null ? null : yield* reminders.timeLabel(userId, pausedUntil))
        }
      })

      return BotReplies.of({ home, waiting, memory: proposals, spend, pause })
    })
  )
}
