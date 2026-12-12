import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { maxNewSuggestionsOf } from "@envoyos/tide-domain/cadence/Cadence"
import {
  type AccountNews,
  Cycle,
  type CycleCounts,
  CycleStarted,
  type CycleTrigger,
  isMissed,
  sinceOf,
  startDecision
} from "@envoyos/tide-domain/cycles/Cycle"
import { Conflict, CycleRunning, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, CycleId, DeviceId, MemoryId, UserId } from "@envoyos/tide-domain/Ids"
import { escapeMarkdown, missedCycleMessage } from "@envoyos/tide-domain/notifications/Messages"
import { WAITING_DAYS } from "@envoyos/tide-domain/people/Waiting"
import { learnedMessage } from "@envoyos/tide-domain/telegram/Messages"
import { and, count, desc, eq, gte, inArray, isNull, ne, notInArray, or, sql } from "drizzle-orm"
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SqlError from "effect/sql/SqlError"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { views } from "../activity/tables.ts"
import { interactions } from "../engagement/tables.ts"
import { ExperimentArms } from "../experiments/ExperimentArms.ts"
import { memory, memoryEvents } from "../memory/tables.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { peopleStats } from "../people/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { suggestionEvents, suggestions } from "../suggestions/tables.ts"
import { replyWindows } from "../windows/tables.ts"
import { cycles } from "./tables.ts"

/** Cycles whose summary goes to Telegram: a conversation's stays in the conversation. */
const TOLD: ReadonlyArray<CycleTrigger> = ["automation", "manual", "weekly"]

type Row = typeof cycles.$inferSelect

const toCycle = (row: Row) =>
  new Cycle({
    id: row.id as CycleId,
    trigger: row.trigger,
    client: row.client,
    status: row.status,
    since: row.since,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    summary: row.summary,
    counts: row.counts
  })

const isRunningTaken = (error: unknown) => {
  if (!(error instanceof EffectDrizzleQueryError) || !Cause.isCause(error.cause)) return false
  const failure = Cause.squash(error.cause)
  return SqlError.isSqlError(failure) && failure.reason._tag === "UniqueViolation" &&
    failure.reason.constraint === "cycles_user_running_idx"
}

/**
 * The agent's cycles: one running per user, abandoned by the next start after 3 hours; each starts from what is new
 * on every account since the last finished cycle, and finishes with a summary and the counts of what it wrote.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Cycles extends Context.Service<Cycles, {
  /** Opens a cycle: abandons one running for 3 hours or more, refuses a younger one. */
  readonly start: (
    userId: UserId,
    by: { readonly deviceId: DeviceId | null; readonly client: string },
    trigger: CycleTrigger
  ) => Effect.Effect<CycleStarted, CycleRunning>
  /** Records the summary and the counts of what was written with this cycle, and tells Telegram. */
  readonly finish: (
    userId: UserId,
    deviceId: DeviceId | null,
    id: CycleId,
    summary: string
  ) => Effect.Effect<Cycle, NotFound | Conflict>
  /** The cycle a device has running, for its MCP calls. */
  readonly current: (userId: UserId, deviceId: DeviceId) => Effect.Effect<CycleId | null>
  /** The latest cycles, newest first. */
  readonly list: (userId: UserId, limit: number) => Effect.Effect<ReadonlyArray<Cycle>>
  /** The latest finished cycle. */
  readonly lastFinished: (userId: UserId) => Effect.Effect<Cycle | null>
  /** Sends the missed-cycle alert when it is due. Returns 1 when sent, else 0. */
  readonly missed: (userId: UserId) => Effect.Effect<number>
}>()("@envoyos/tide-server/Cycles") {
  static readonly layer = Layer.effect(
    Cycles,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const settings = yield* UserSettings
      const notifications = yield* Notifications
      const arms = yield* ExperimentArms
      const mine = (userId: UserId) => eq(cycles.userId, userId as `user_${string}`)

      const running = (userId: UserId) =>
        db.select().from(cycles).where(and(mine(userId), eq(cycles.status, "running"))).pipe(
          Effect.map(([row]) => row),
          Effect.orDie
        )

      const lastFinishedRow = (userId: UserId) =>
        db.select().from(cycles).where(and(mine(userId), eq(cycles.status, "finished")))
          .orderBy(desc(cycles.finishedAt)).limit(1).pipe(Effect.map(([row]) => row), Effect.orDie)

      const newsOf = Effect.fnUntraced(function*(userId: UserId, account: Account, since: DateTime.Utc) {
        const owner = userId as `user_${string}`
        const id = account.id as `account_${string}`
        const total = (rows: Effect.Effect<Array<{ n: number }>, unknown>) =>
          rows.pipe(Effect.map(([row]) => row?.n ?? 0), Effect.orDie)

        // Only originals count against the cycle's budget; replies follow conversations.
        const proposed = yield* total(
          db.select({ n: count() }).from(suggestions).where(and(
            eq(suggestions.userId, owner),
            eq(suggestions.accountId, id),
            eq(suggestions.status, "proposed"),
            notInArray(suggestions.kind, ["reply", "mentionReply"])
          ))
        )
        const openSuggestions = yield* total(
          db.select({ n: count() }).from(suggestions).where(and(
            eq(suggestions.userId, owner),
            eq(suggestions.accountId, id),
            inArray(suggestions.status, ["proposed", "kept", "scheduled"])
          ))
        )
        const feedPosts = yield* total(
          db.select({ n: count() }).from(views).where(and(
            eq(views.userId, owner),
            eq(views.accountId, id),
            gte(views.at, since)
          ))
        )
        const mentions = yield* total(
          db.select({ n: count() }).from(interactions).where(and(
            eq(interactions.userId, owner),
            eq(interactions.accountId, id),
            inArray(interactions.kind, ["replied", "mentioned", "quoted"]),
            gte(interactions.at, since)
          ))
        )
        const peopleWaiting = yield* total(
          db.select({ n: count() }).from(peopleStats).where(and(
            eq(peopleStats.userId, owner),
            eq(peopleStats.accountId, id),
            gte(peopleStats.waitingSince, DateTime.subtractDuration(yield* DateTime.now, Duration.days(WAITING_DAYS)))
          ))
        )
        const openWindows = yield* total(
          db.select({ n: count() }).from(replyWindows).innerJoin(
            suggestions,
            and(eq(suggestions.userId, replyWindows.userId), eq(suggestions.id, replyWindows.suggestionId))
          ).where(and(
            eq(replyWindows.userId, owner),
            eq(replyWindows.accountId, id),
            eq(replyWindows.decision, "ping"),
            inArray(suggestions.status, ["proposed", "kept", "scheduled"])
          ))
        )
        const answers = yield* db.select({ kind: suggestionEvents.kind, n: count() }).from(suggestionEvents)
          .innerJoin(
            suggestions,
            and(eq(suggestions.userId, suggestionEvents.userId), eq(suggestions.id, suggestionEvents.suggestionId))
          ).where(and(
            eq(suggestionEvents.userId, owner),
            eq(suggestions.accountId, id),
            inArray(suggestionEvents.kind, ["posted", "skipped", "edited", "noted"]),
            gte(suggestionEvents.at, since)
          )).groupBy(suggestionEvents.kind).pipe(Effect.orDie)
        const answered = (kind: string) => answers.find((row) => row.kind === kind)?.n ?? 0
        const proposedMemory = yield* total(
          db.select({ n: count() }).from(memory).where(and(
            eq(memory.userId, owner),
            eq(memory.status, "proposed"),
            or(eq(memory.accountId, id), isNull(memory.accountId))
          ))
        )
        const running = yield* arms.running(userId, account.id)
        const [cadence] = yield* db.select({ data: memory.data }).from(memory).where(and(
          eq(memory.userId, owner),
          eq(memory.accountId, id),
          eq(memory.kind, "brief"),
          eq(memory.field, "cadence"),
          eq(memory.status, "active")
        )).pipe(Effect.orDie)

        return {
          accountId: account.id,
          handle: account.handle,
          openSuggestions,
          feedPosts,
          mentions,
          peopleWaiting,
          openWindows,
          posted: answered("posted"),
          skipped: answered("skipped"),
          edited: answered("edited"),
          noted: answered("noted"),
          proposedMemory,
          maxNewSuggestions: maxNewSuggestionsOf(cadence?.data?._tag === "cadence" ? cadence.data : null, proposed),
          experiment: running === null ? null : {
            id: running.experiment.id,
            question: running.experiment.question,
            variable: running.experiment.variable,
            arms: running.experiment.arms.map((arm) => ({
              ...arm,
              count: running.counts.find(([name]) => name === arm.name)?.[1] ?? 0
            })),
            nextArm: running.nextArm,
            due: running.due
          }
        } satisfies AccountNews
      })

      const start = Effect.fn("Cycles.start")(function*(
        userId: UserId,
        by: { readonly deviceId: DeviceId | null; readonly client: string },
        trigger: CycleTrigger
      ) {
        const now = yield* DateTime.now
        const opened = yield* db.transaction(Effect.fnUntraced(function*(tx) {
          const [current] = yield* tx.select().from(cycles).where(and(mine(userId), eq(cycles.status, "running")))
            .for("update")
          const decision = startDecision(current ?? null, now)
          if (decision === "busy") return { busy: current! } as const
          // An abandoned cycle keeps what it wrote, labelled with its id.
          if (decision === "abandonAndStart") {
            yield* tx.update(cycles).set({ status: "abandoned" }).where(and(mine(userId), eq(cycles.id, current!.id)))
          }
          // A fallback refresh only drafts mention replies: the agent's next cycle still reads from the last one of its own.
          const [last] = yield* tx.select({ startedAt: cycles.startedAt }).from(cycles)
            .where(and(mine(userId), eq(cycles.status, "finished"), ne(cycles.trigger, "fallback")))
            .orderBy(desc(cycles.finishedAt)).limit(1)
          const [row] = yield* tx.insert(cycles).values({
            userId: userId as `user_${string}`,
            id: typeid("cycle").toString() as `cycle_${string}`,
            trigger,
            client: by.client,
            deviceId: by.deviceId as `device_${string}` | null,
            status: "running",
            since: sinceOf(last?.startedAt ?? null, now),
            startedAt: now,
            finishedAt: null,
            summary: null,
            counts: null
          }).returning()
          return { row: row!, abandoned: current === undefined ? null : current.id as CycleId } as const
        })).pipe(
          // Two starts at once: the second insert meets the first's running row.
          Effect.catch((error) =>
            isRunningTaken(error)
              ? Effect.flatMap(
                running(userId),
                (busy) => busy === undefined ? Effect.die(error) : Effect.succeed({ busy } as const)
              )
              : Effect.die(error)
          )
        )
        if ("busy" in opened) {
          return yield* new CycleRunning({ cycleId: opened.busy.id, startedAt: opened.busy.startedAt })
        }

        const news = yield* Effect.forEach(
          yield* accounts.list(userId),
          (account) => newsOf(userId, account, opened.row.since),
          { concurrency: 4 }
        )
        return new CycleStarted({
          cycle: toCycle(opened.row),
          abandoned: opened.abandoned,
          accounts: news,
          experimentsDue: news.some((each) => each.experiment?.due === true)
        })
      })

      // What a cycle wrote, from the events labelled with its id, per account.
      const countsOf = Effect.fnUntraced(function*(userId: UserId, id: CycleId) {
        const owner = userId as `user_${string}`
        const suggestionRows = yield* db.select({
          accountId: suggestions.accountId,
          kind: suggestionEvents.kind,
          n: count()
        }).from(suggestionEvents).innerJoin(
          suggestions,
          and(eq(suggestions.userId, suggestionEvents.userId), eq(suggestions.id, suggestionEvents.suggestionId))
        ).where(and(
          eq(suggestionEvents.userId, owner),
          sql`${suggestionEvents.by}->>'cycleId' = ${id}`,
          inArray(suggestionEvents.kind, ["created", "updated", "withdrawn"])
        )).groupBy(suggestions.accountId, suggestionEvents.kind).pipe(Effect.orDie)
        const memoryRows = yield* db.select({ accountId: memory.accountId, kind: memoryEvents.kind, n: count() })
          .from(memoryEvents).innerJoin(
            memory,
            and(eq(memory.userId, memoryEvents.userId), eq(memory.id, memoryEvents.memoryId))
          ).where(and(
            eq(memoryEvents.userId, owner),
            sql`${memoryEvents.by}->>'cycleId' = ${id}`,
            inArray(memoryEvents.kind, ["created", "promoted", "retired"])
          )).groupBy(memory.accountId, memoryEvents.kind).pipe(Effect.orDie)

        const accountIds = [...new Set([...suggestionRows, ...memoryRows].map((row) => row.accountId))]
          // Memory for every account first, then each account in a fixed order.
          .sort((a, b) => (a ?? "").localeCompare(b ?? ""))
        const n = (
          rows: ReadonlyArray<{ accountId: string | null; kind: string; n: number }>,
          accountId: string | null,
          kind: string
        ) => rows.find((row) => row.accountId === accountId && row.kind === kind)?.n ?? 0
        const accountsCounted: CycleCounts["accounts"] = accountIds.map((accountId) => ({
          accountId: accountId as AccountId | null,
          suggestions: {
            created: n(suggestionRows, accountId, "created"),
            updated: n(suggestionRows, accountId, "updated"),
            withdrawn: n(suggestionRows, accountId, "withdrawn")
          },
          memory: {
            written: n(memoryRows, accountId, "created"),
            promoted: n(memoryRows, accountId, "promoted"),
            retired: n(memoryRows, accountId, "retired")
          }
        }))
        return { accounts: accountsCounted }
      })

      const finish = Effect.fn("Cycles.finish")(function*(
        userId: UserId,
        deviceId: DeviceId | null,
        id: CycleId,
        summary: string
      ) {
        const [row] = yield* db.select().from(cycles).where(and(mine(userId), eq(cycles.id, id as `cycle_${string}`)))
          .pipe(Effect.orDie)
        // A cycle another device started is not this caller's to finish.
        if (row === undefined || row.deviceId !== deviceId) return yield* new NotFound({ resource: "cycle", id })
        if (row.status !== "running") return yield* new Conflict({ reason: "statusNotAllowed" })

        const counts = yield* countsOf(userId, id)
        const [done] = yield* db.update(cycles).set({
          status: "finished",
          finishedAt: yield* DateTime.now,
          summary,
          counts
        }).where(and(mine(userId), eq(cycles.id, row.id), eq(cycles.status, "running"))).returning().pipe(Effect.orDie)
        if (done === undefined) return yield* new Conflict({ reason: "statusNotAllowed" })

        if (counts.accounts.some(({ memory }) => memory.written > 0 || memory.promoted > 0)) {
          const rows = yield* db.select({
            memoryId: memory.id,
            text: memory.text,
            kind: memoryEvents.kind
          }).from(memoryEvents).innerJoin(
            memory,
            and(eq(memory.userId, memoryEvents.userId), eq(memory.id, memoryEvents.memoryId))
          ).where(and(
            eq(memoryEvents.userId, userId as `user_${string}`),
            sql`${memoryEvents.by}->>'cycleId' = ${id}`,
            inArray(memoryEvents.kind, ["created", "promoted"]),
            ne(memory.status, "retired")
          )).orderBy(desc(memoryEvents.at), desc(memoryEvents.id)).pipe(Effect.orDie)

          // An entry written and promoted together needs one Undo that removes the new entry.
          const learned = new Map(rows.map((row) => [row.memoryId, row]))
          const entries = Array.from(learned.values()).slice(0, 3).map((row) => ({
            memoryId: row.memoryId as MemoryId,
            text: row.text,
            was: row.kind === "created" ? "created" as const : "promoted" as const
          }))
          if (entries.length > 0) {
            yield* notifications.send(userId, {
              kind: "learned",
              key: `learned:${id}`,
              accountId: null,
              markdown: learnedMessage({ entries, more: learned.size - entries.length }),
              buttons: entries.map(({ memoryId, was }, index) => ({
                label: `Undo ${index + 1}`,
                action: { _tag: "learnedUndo", memoryId, was }
              }))
            }).pipe(Effect.catchTag("Unavailable", (error) => Effect.logWarning("Memory changes weren't sent", error)))
          }
        }

        if (TOLD.includes(done.trigger)) {
          yield* notifications.send(userId, {
            kind: "agent",
            key: `agent:cycle:${done.id}`,
            accountId: null,
            // The agent's words, shown as written: never a link or formatting it slipped in.
            markdown: `**tide's cycle**\n\n${escapeMarkdown(summary)}`
          }).pipe(
            Effect.catchTag("Unavailable", (error) => Effect.logWarning("A cycle's summary wasn't sent", error))
          )
        }
        return toCycle(done)
      })

      const current = Effect.fn("Cycles.current")(function*(userId: UserId, deviceId: DeviceId) {
        const [row] = yield* db.select({ id: cycles.id }).from(cycles).where(and(
          mine(userId),
          eq(cycles.status, "running"),
          eq(cycles.deviceId, deviceId as `device_${string}`)
        )).pipe(Effect.orDie)
        return row === undefined ? null : row.id as CycleId
      })

      const list = Effect.fn("Cycles.list")(function*(userId: UserId, limit: number) {
        const rows = yield* db.select().from(cycles).where(mine(userId)).orderBy(desc(cycles.startedAt)).limit(limit)
          .pipe(Effect.orDie)
        return rows.map(toCycle)
      })

      const lastFinished = Effect.fn("Cycles.lastFinished")(function*(userId: UserId) {
        const row = yield* lastFinishedRow(userId)
        return row === undefined ? null : toCycle(row)
      })

      const missed = Effect.fn("Cycles.missed")(function*(userId: UserId) {
        const now = yield* DateTime.now
        const { agent, timeZone } = yield* settings.get(userId)
        const last = yield* lastFinishedRow(userId)
        if (last?.finishedAt == null || !isMissed(last.finishedAt, now, agent.missedCycleAlertHours)) return 0
        // A cycle at work now will finish soon; one left running for hours is as good as missed.
        const working = yield* running(userId)
        if (startDecision(working ?? null, now) === "busy") return 0

        const outcome = yield* notifications.send(userId, {
          kind: "missedCycle",
          key: `missedCycle:${last.id}`,
          accountId: null,
          markdown: missedCycleMessage({
            hours: Math.floor(Duration.toHours(DateTime.distance(last.finishedAt, now))),
            lastAt: last.finishedAt,
            now,
            timeZone
          })
        })
        return outcome._tag === "Sent" ? 1 : 0
      }, Effect.catchTag("Unavailable", () => Effect.succeed(0)))

      return Cycles.of({ start, finish, current, list, lastFinished, missed })
    })
  )
}
