import { ModelsStatus, type SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { checkSpend, JOBS, ModelJob, type SpendCheck } from "@envoyos/tide-domain/models/Jobs"
import { costMicros, type ModelPrice, type TokenUsage } from "@envoyos/tide-domain/models/Prices"
import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { and, desc, eq, gte, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { Models } from "../../platform/models/Models.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { modelSpend } from "./tables.ts"

const micros = (dollars: number) => Math.round(dollars * 1_000_000)

const CROSSED = {
  day: (usd: number) =>
    `tide's models used today's budget ($${usd}). They pause until midnight UTC. Ask and matching come back then; ` +
    "everything else in tide works.",
  month: (usd: number) =>
    `tide's models used this month's budget ($${usd}). They pause until the first of the month, UTC; everything ` +
    "else in tide works."
} as const

/**
 * The day's and the month's spend after a call, in micro-dollars.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SpendTotals {
  readonly day: number
  readonly month: number
}

/**
 * Each user's spend on the server's models, per UTC day, job and model, against their caps: the day's (their
 * setting) and the month's (their setting, at most the server's `AI_MONTHLY_USD`). Every model call is checked before
 * (`check`, by the job's tier) and recorded after; the call that crosses a cap tells the owner once on Telegram.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Spend extends Context.Service<Spend, {
  /** Whether `job` may run now for the user: off without a key or with its switch off, else by its tier. */
  readonly check: (userId: UserId, job: ModelJob) => Effect.Effect<SpendCheck>
  /** Adds a call to today's row and answers the day's and month's totals. Notifies once when a cap is crossed. */
  readonly record: (
    userId: UserId,
    job: ModelJob,
    model: string,
    usage: TokenUsage,
    price?: ModelPrice
  ) => Effect.Effect<SpendTotals>
  /** The models' state, spend and caps, and each job's check, for Settings → AI and Home's meter. */
  readonly status: (userId: UserId) => Effect.Effect<ModelsStatus>
  /** Spend by day, job and model over the last `days` UTC days, newest day first. */
  readonly history: (userId: UserId, days: number) => Effect.Effect<ReadonlyArray<SpendRow>>
}>()("@envoyos/tide-server/Spend") {
  static readonly layer = Layer.effect(
    Spend,
    Effect.gen(function*() {
      const db = yield* Database
      const settings = yield* UserSettings
      const notifications = yield* Notifications
      const routing = yield* Models
      const { ai } = yield* AppConfig
      const owner = (userId: UserId) => userId as `user_${string}`

      const capsOf = (user: Settings) => ({
        day: micros(user.spend.dayUsd),
        month: micros(Math.min(user.spend.monthUsd, ai.monthlyUsd))
      })

      // The day's and the month's spend (days are `YYYY-MM-DD`, so the month's first day orders).
      const totals = Effect.fnUntraced(function*(userId: UserId, day: string) {
        const [row] = yield* db.select({
          day: sql<string>`coalesce(sum(${modelSpend.costMicros}) filter (where ${modelSpend.day} = ${day}), 0)`,
          month: sql<string>`coalesce(sum(${modelSpend.costMicros}), 0)`
        }).from(modelSpend).where(and(
          eq(modelSpend.userId, owner(userId)),
          gte(modelSpend.day, `${day.slice(0, 7)}-01`)
        )).pipe(Effect.orDie)
        return { day: Number(row?.day ?? 0), month: Number(row?.month ?? 0) }
      })

      const today = Effect.map(DateTime.now, DateTime.formatIsoDateUtc)

      const checkWith = (user: Settings, job: ModelJob, spent: SpendTotals, available = routing.on): SpendCheck => {
        const caps = capsOf(user)
        return checkSpend({
          job,
          on: available && user.models.on && !user.models.off.includes(job),
          day: { spent: spent.day, cap: caps.day },
          month: { spent: spent.month, cap: caps.month }
        })
      }

      const check = Effect.fn("Spend.check")(function*(userId: UserId, job: ModelJob) {
        const user = yield* settings.get(userId)
        return checkWith(user, job, yield* totals(userId, yield* today))
      })

      const record = Effect.fn("Spend.record")(
        function*(userId: UserId, job: ModelJob, model: string, usage: TokenUsage, price?: ModelPrice) {
          const day = yield* today
          const cost = costMicros(model, usage, JOBS[job].cacheTtl, price)
          yield* Effect.annotateCurrentSpan({ "tide.model.job": job, "tide.model.cost": cost })

          yield* db.insert(modelSpend).values({
            userId: owner(userId),
            day,
            job,
            model,
            calls: 1,
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
            cacheReadTokens: usage.cacheReadTokens,
            cacheWriteTokens: usage.cacheWriteTokens,
            costMicros: cost
          }).onConflictDoUpdate({
            target: [modelSpend.userId, modelSpend.day, modelSpend.job, modelSpend.model],
            set: {
              calls: sql`${modelSpend.calls} + 1`,
              inputTokens: sql`${modelSpend.inputTokens} + ${usage.inputTokens}`,
              outputTokens: sql`${modelSpend.outputTokens} + ${usage.outputTokens}`,
              cacheReadTokens: sql`${modelSpend.cacheReadTokens} + ${usage.cacheReadTokens}`,
              cacheWriteTokens: sql`${modelSpend.cacheWriteTokens} + ${usage.cacheWriteTokens}`,
              costMicros: sql`${modelSpend.costMicros} + ${cost}`
            }
          }).pipe(Effect.orDie)
          const spent = yield* totals(userId, day)

          // The call that crossed a cap, once each: the key makes a second crossing a duplicate.
          const user = yield* settings.get(userId)
          const caps = capsOf(user)
          const crossed = (total: number, cap: number) => total >= cap && total - cost < cap
          const tell = (key: string, markdown: string) =>
            notifications.send(userId, { kind: "spend", key, accountId: null, markdown }).pipe(
              Effect.catchTag("Unavailable", (error) => Effect.logWarning("The spend alert wasn't sent", error))
            )
          if (crossed(spent.month, caps.month)) {
            yield* tell(`spend:month:${day.slice(0, 7)}`, CROSSED.month(caps.month / 1_000_000))
          } else if (crossed(spent.day, caps.day)) {
            yield* tell(`spend:day:${day}`, CROSSED.day(caps.day / 1_000_000))
          }
          return spent
        }
      )

      const status = Effect.fn("Spend.status")(function*(userId: UserId) {
        const user = yield* settings.get(userId)
        const spent = yield* totals(userId, yield* today)
        const caps = capsOf(user)
        const models = routing.current ? yield* routing.current : routing

        return new ModelsStatus({
          on: models.on && user.models.on,
          keyPresent: models.on,
          draftModel: models.draftModel,
          smallModel: models.smallModel,
          day: { spentMicros: spent.day, capMicros: caps.day },
          month: { spentMicros: spent.month, capMicros: caps.month, serverCapMicros: micros(ai.monthlyUsd) },
          jobs: ModelJob.literals.map((job) => ({
            job,
            on: !user.models.off.includes(job),
            check: checkWith(user, job, spent, models.on)
          }))
        })
      })

      const history = Effect.fn("Spend.history")(function*(userId: UserId, days: number) {
        const from = DateTime.formatIsoDateUtc(
          DateTime.subtractDuration(yield* DateTime.now, Duration.days(days - 1))
        )
        return yield* db.select({
          day: modelSpend.day,
          job: modelSpend.job,
          model: modelSpend.model,
          calls: modelSpend.calls,
          costMicros: modelSpend.costMicros
        }).from(modelSpend).where(and(eq(modelSpend.userId, owner(userId)), gte(modelSpend.day, from)))
          .orderBy(desc(modelSpend.day), modelSpend.job, modelSpend.model).pipe(Effect.orDie)
      })

      return Spend.of({ check, record, status, history })
    })
  )
}
