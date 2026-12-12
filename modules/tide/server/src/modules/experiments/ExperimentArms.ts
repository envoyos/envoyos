import { InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import { armAllowed, nextArm } from "@envoyos/tide-domain/experiments/Arms"
import { Experiment, isDue } from "@envoyos/tide-domain/experiments/Experiment"
import type { AccountId, ExperimentId, MemoryId, UserId } from "@envoyos/tide-domain/Ids"
import { OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, count, eq, inArray } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { suggestions } from "../suggestions/tables.ts"
import { experiments } from "./tables.ts"

type Row = typeof experiments.$inferSelect

/**
 * An experiment as its row stores it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const toExperiment = (row: Row) =>
  new Experiment({
    id: row.id as ExperimentId,
    accountId: row.accountId as AccountId,
    question: row.question,
    variable: row.variable,
    arms: row.arms,
    minPerArm: row.minPerArm,
    status: row.status,
    startedAt: row.startedAt,
    endsAt: row.endsAt,
    finishedAt: row.finishedAt,
    verdict: row.verdict,
    lessonId: row.lessonId as MemoryId | null
  })

/**
 * An account's running experiment, the arm to write for next, and each arm's suggestions posted or open.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Running {
  readonly experiment: Experiment
  readonly nextArm: string
  readonly counts: ReadonlyArray<readonly [string, number]>
  /** Every arm has its posts, or its time is up: the weekly review finishes it. */
  readonly due: boolean
}

/**
 * The arms of running experiments, read where suggestions are written: which arm comes next, and whether a suggestion
 * may be written for an arm (the experiment running, on the suggestion's account, and the arms kept even).
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ExperimentArms extends Context.Service<ExperimentArms, {
  /** The account's running experiment, if any. */
  readonly running: (userId: UserId, accountId: AccountId) => Effect.Effect<Running | null>
  /** Refuses a suggestion for an arm it may not have: `InvalidRequest` names the arm to write instead. */
  readonly check: (
    userId: UserId,
    accountId: AccountId,
    experiment: { readonly id: ExperimentId; readonly arm: string }
  ) => Effect.Effect<void, NotFound | InvalidRequest>
}>()("@envoyos/tide-server/ExperimentArms") {
  static readonly layer = Layer.effect(
    ExperimentArms,
    Effect.gen(function*() {
      const db = yield* Database

      const countsOf = Effect.fnUntraced(function*(userId: UserId, row: Row) {
        const rows = yield* db.select({ arm: suggestions.arm, status: suggestions.status, n: count() }).from(
          suggestions
        )
          .where(and(
            eq(suggestions.userId, userId as `user_${string}`),
            eq(suggestions.experimentId, row.id),
            inArray(suggestions.status, [...OpenStatus.literals, "posted"])
          )).groupBy(suggestions.arm, suggestions.status).pipe(Effect.orDie)
        const of = (arm: string, posted: boolean) =>
          rows.filter((each) => each.arm === arm && (!posted || each.status === "posted"))
            .reduce((sum, each) => sum + each.n, 0)
        return {
          counts: row.arms.map((arm) => [arm.name, of(arm.name, false)] as const),
          posted: row.arms.map((arm) => of(arm.name, true))
        }
      })

      const running = Effect.fn("ExperimentArms.running")(function*(userId: UserId, accountId: AccountId) {
        const [row] = yield* db.select().from(experiments).where(and(
          eq(experiments.userId, userId as `user_${string}`),
          eq(experiments.accountId, accountId as `account_${string}`),
          eq(experiments.status, "running")
        )).pipe(Effect.orDie)
        if (row === undefined) return null
        const { counts, posted } = yield* countsOf(userId, row)
        const experiment = toExperiment(row)
        return { experiment, nextArm: nextArm(counts), counts, due: isDue(experiment, posted, yield* DateTime.now) }
      })

      const check = Effect.fn("ExperimentArms.check")(function*(
        userId: UserId,
        accountId: AccountId,
        experiment: { readonly id: ExperimentId; readonly arm: string }
      ) {
        const [row] = yield* db.select().from(experiments).where(and(
          eq(experiments.userId, userId as `user_${string}`),
          eq(experiments.id, experiment.id as `experiment_${string}`)
        )).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "experiment", id: experiment.id })
        if (row.status !== "running" || row.accountId !== accountId) {
          return yield* new InvalidRequest({ field: "experiment.id", problem: "notAllowed" })
        }
        const { counts } = yield* countsOf(userId, row)
        if (!armAllowed(counts, experiment.arm)) {
          return yield* new InvalidRequest({
            field: "experiment.arm",
            problem: "notAllowed",
            expected: nextArm(counts)
          })
        }
      })

      return ExperimentArms.of({ running, check })
    })
  )
}
