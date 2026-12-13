/**
 * Read Tide's share of the Intelligence ledger. The gateway reserves every provider call.
 * @stability unstable
 * @since 0.0.1
 */
import { boundary, list } from "@envoyos/ai/Budgets"
import { costs } from "@envoyos/ai/Reports"
import { Database } from "@envoyos/database/Database"
import { ModelsStatus, type SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { checkSpend, JOBS, ModelJob, type SpendCheck } from "@envoyos/tide-domain/models/Jobs"
import { Clock, Context, Effect, Layer } from "effect"
import { fromString, toUUID } from "typeid-js"

import { Models } from "../../platform/models/Models.ts"
import { UserSettings } from "../settings/UserSettings.ts"

type Availability = Pick<Models["Service"], "drafting" | "classification" | "paused">

const principal = (userId: UserId) => ({
  owner: toUUID(fromString(userId, "user")),
  apps: ["tide"],
  fresh: false,
  trace: crypto.randomUUID()
})

/**
 * Apply personal job preferences and defer low-priority work near an app-wide limit.
 * Role, provider and other overlapping limits apply at dispatch.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Spend extends Context.Service<Spend, {
  readonly check: (userId: UserId, job: ModelJob, models?: Availability) => Effect.Effect<SpendCheck>
  readonly status: (userId: UserId) => Effect.Effect<ModelsStatus>
  readonly history: (userId: UserId, days: number) => Effect.Effect<ReadonlyArray<SpendRow>>
}>()("@envoyos/tide-server/Spend") {
  static readonly layer = Layer.effect(
    Spend,
    Effect.gen(function*() {
      const db = yield* Database
      const settings = yield* UserSettings
      const routing = yield* Models
      const current = routing.current ?? Effect.succeed(routing)

      const read = Effect.fn("Spend.read")(
        function*(userId: UserId, models: Availability) {
          const actor = principal(userId)
          const now = yield* Clock.currentTimeMillis
          const user = yield* settings.get(userId)
          const policies = yield* list(actor)
          const rows = yield* costs(actor, boundary("month", now), now, "tide")

          const window = (period: "day" | "month") => {
            const start = boundary(period, now)
            const policy = policies.find(({ config }) =>
              config.app === "tide" && config.period === period && !config.role && !config.model &&
              !config.provider && !config.agent && (!config.notifyOnly || config.paused)
            )?.config
            const spentMicros = rows.reduce((sum, row) => sum + (row.day >= start ? row.cost : 0), 0)
            const capMicros = policy?.limit ?? null

            return { spentMicros, capMicros, paused: policy?.paused ?? false }
          }

          const day = window("day")
          const month = window("month")
          const paused = models.paused || day.paused || month.paused
          const on = user.models.on && !paused
          const check = (job: ModelJob) => checkSpend({
            job,
            on: on && !user.models.off.includes(job) &&
              (JOBS[job].role === "small" ? models.classification : models.drafting),
            day: { spent: day.spentMicros, cap: day.capMicros ?? Infinity },
            month: { spent: month.spentMicros, cap: month.capMicros ?? Infinity }
          })

          return { day, month, check, on, paused, off: user.models.off }
        },
        Effect.provideService(Database, db),
        Effect.orDie
      )

      const check = Effect.fn("Spend.check")(function*(userId: UserId, job: ModelJob, models?: Availability) {
        return (yield* read(userId, models ?? (yield* current))).check(job)
      })

      const status = Effect.fn("Spend.status")(function*(userId: UserId) {
        const models = yield* current
        const { day, month, check, on, paused, off } = yield* read(userId, models)

        return new ModelsStatus({
          on: models.on && on,
          drafting: models.drafting,
          classification: models.classification,
          paused,
          draftModel: models.draftModel,
          smallModel: models.smallModel,
          day,
          month,
          jobs: ModelJob.literals.map((job) => ({
            job,
            on: !off.includes(job),
            check: check(job)
          }))
        })
      })

      const history = Effect.fn("Spend.history")(
        function*(userId: UserId, days: number) {
          const now = yield* Clock.currentTimeMillis
          const from = boundary("day", now) - (days - 1) * 86_400_000
          const rows = yield* costs(principal(userId), from, now, "tide")

          return rows.map((row) => ({
            day: new Date(row.day).toISOString().slice(0, 10),
            role: row.role ?? "other",
            model: row.model,
            calls: row.requests,
            costMicros: row.cost
          }))
        },
        Effect.provideService(Database, db),
        Effect.orDie
      )

      return Spend.of({ check, status, history })
    })
  )
}
