import { Conflict, NotFound } from "@envoyos/tide-domain/Errors"
import { bootstrapMedianDiff } from "@envoyos/tide-domain/experiments/Bootstrap"
import {
  type Experiment,
  type ExperimentFinish,
  type ExperimentInput,
  ExperimentState,
  isDue
} from "@envoyos/tide-domain/experiments/Experiment"
import type { AccountId, ExperimentId, MemoryId, UserId } from "@envoyos/tide-domain/Ids"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { median } from "@envoyos/tide-domain/results/Median"
import { OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, desc, eq, inArray } from "drizzle-orm"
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
import { Memory } from "../memory/Memory.ts"
import { suggestions } from "../suggestions/tables.ts"
import { toExperiment } from "./ExperimentArms.ts"
import { experiments } from "./tables.ts"

const DEFAULT_MIN_PER_ARM = 5
const DEFAULT_DAYS = 21

const isRunningTaken = (error: unknown) => {
  if (!(error instanceof EffectDrizzleQueryError) || !Cause.isCause(error.cause)) return false
  const failure = Cause.squash(error.cause)
  return SqlError.isSqlError(failure) && failure.reason._tag === "UniqueViolation" &&
    failure.reason.constraint === "experiments_user_account_running_idx"
}

// The same experiment always draws the same bootstrap: its id is the seed.
const seedOf = (id: string) => [...id].reduce((seed, character) => (seed * 31 + character.charCodeAt(0)) >>> 0, 7)

/**
 * Experiments: started and finished by the agent (the weekly review decides when), abandoned by the owner. A
 * suggestion written for an arm counts toward it while open and once posted; the state compares each arm's posted
 * outcomes with the first arm's. A finish with a lesson writes it to memory with the experiment and its posted
 * suggestions as evidence.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Experiments extends Context.Service<Experiments, {
  readonly start: (
    userId: UserId,
    input: ExperimentInput,
    by: Origin
  ) => Effect.Effect<Experiment, NotFound | Conflict>
  readonly finish: (
    userId: UserId,
    id: ExperimentId,
    input: typeof ExperimentFinish.Type,
    by: Origin
  ) => Effect.Effect<{ readonly experiment: Experiment; readonly state: ExperimentState }, NotFound | Conflict>
  readonly abandon: (userId: UserId, id: ExperimentId) => Effect.Effect<Experiment, NotFound | Conflict>
  readonly get: (
    userId: UserId,
    id: ExperimentId
  ) => Effect.Effect<{ readonly experiment: Experiment; readonly state: ExperimentState }, NotFound>
  readonly list: (userId: UserId, query: {
    readonly account?: AccountId | undefined
    readonly status?: Experiment["status"] | undefined
  }) => Effect.Effect<ReadonlyArray<Experiment>, NotFound>
}>()("@envoyos/tide-server/Experiments") {
  static readonly layer = Layer.effect(
    Experiments,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* Memory
      const owned = (userId: UserId, id: string) =>
        and(eq(experiments.userId, userId as `user_${string}`), eq(experiments.id, id as `experiment_${string}`))

      const rowOf = Effect.fnUntraced(function*(userId: UserId, id: ExperimentId) {
        const [row] = yield* db.select().from(experiments).where(owned(userId, id)).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "experiment", id })
        return row
      })

      const stateOf = Effect.fnUntraced(function*(userId: UserId, experiment: Experiment) {
        const rows = yield* db.select({
          id: suggestions.id,
          arm: suggestions.arm,
          status: suggestions.status,
          outcome: suggestions.outcome
        })
          .from(suggestions).where(and(
            eq(suggestions.userId, userId as `user_${string}`),
            eq(suggestions.experimentId, experiment.id as `experiment_${string}`),
            inArray(suggestions.status, [...OpenStatus.literals, "posted"])
          )).pipe(Effect.orDie)
        const posted = (arm: string) => rows.filter((row) => row.arm === arm && row.status === "posted")
        const impressions = (arm: string) => posted(arm).flatMap((row) => row.outcome?.relative?.impressions ?? [])
        const first = impressions(experiment.arms[0]!.name)
        const seed = seedOf(experiment.id)
        const arms = experiment.arms.map((arm, index) => ({
          name: arm.name,
          posts: posted(arm.name).length,
          open: rows.filter((row) => row.arm === arm.name && row.status !== "posted").length,
          medianRelativeImpressions: median(impressions(arm.name)),
          medianRelativeEngagement: median(
            posted(arm.name).flatMap((row) => row.outcome?.relative?.engagementRate ?? [])
          ),
          interval: index === 0 ? null : bootstrapMedianDiff(first, impressions(arm.name), { seed })
        }))
        return {
          state: new ExperimentState({
            arms,
            due: experiment.status === "running" &&
              isDue(experiment, arms.map((arm) => arm.posts), yield* DateTime.now)
          }),
          posted: rows.filter((row) => row.status === "posted")
        }
      })

      const start = Effect.fn("Experiments.start")(function*(userId: UserId, input: ExperimentInput, _by: Origin) {
        yield* accounts.get(userId, input.account)
        const now = yield* DateTime.now
        const [row] = yield* db.insert(experiments).values({
          userId: userId as `user_${string}`,
          id: typeid("experiment").toString() as `experiment_${string}`,
          accountId: input.account as `account_${string}`,
          question: input.question,
          variable: input.variable,
          arms: input.arms,
          minPerArm: input.minPerArm ?? DEFAULT_MIN_PER_ARM,
          status: "running",
          startedAt: now,
          endsAt: DateTime.addDuration(now, Duration.days(input.days ?? DEFAULT_DAYS)),
          finishedAt: null,
          verdict: null,
          lessonId: null
        }).returning().pipe(
          Effect.catch((error) =>
            isRunningTaken(error)
              ? Effect.flatMap(
                db.select({ id: experiments.id }).from(experiments).where(and(
                  eq(experiments.userId, userId as `user_${string}`),
                  eq(experiments.accountId, input.account as `account_${string}`),
                  eq(experiments.status, "running")
                )).pipe(Effect.orDie),
                ([running]) => Effect.fail(new Conflict({ reason: "experimentRunning", existingId: running?.id }))
              )
              : Effect.die(error)
          )
        )
        return toExperiment(row!)
      })

      // Closes a running experiment; another status is `Conflict`.
      const close = Effect.fnUntraced(function*(
        userId: UserId,
        id: ExperimentId,
        changes: { readonly status: "done" | "abandoned"; readonly verdict?: string; readonly lessonId?: MemoryId }
      ) {
        const row = yield* rowOf(userId, id)
        if (row.status !== "running") return yield* new Conflict({ reason: "statusNotAllowed" })
        const [done] = yield* db.update(experiments).set({
          status: changes.status,
          finishedAt: yield* DateTime.now,
          verdict: changes.verdict ?? null,
          lessonId: (changes.lessonId ?? null) as `memory_${string}` | null
        }).where(and(owned(userId, id), eq(experiments.status, "running"))).returning().pipe(Effect.orDie)
        if (done === undefined) return yield* new Conflict({ reason: "statusNotAllowed" })
        return toExperiment(done)
      })

      const finish = Effect.fn("Experiments.finish")(function*(
        userId: UserId,
        id: ExperimentId,
        input: typeof ExperimentFinish.Type,
        by: Origin
      ) {
        const row = yield* rowOf(userId, id)
        if (row.status !== "running") return yield* new Conflict({ reason: "statusNotAllowed" })
        const { posted } = yield* stateOf(userId, toExperiment(row))
        const lesson = input.lesson === undefined ? undefined : yield* memory.write(userId, by, {
          ...input.lesson,
          evidence: [
            { type: "stat" as const, id },
            ...posted.slice(0, 18).map((suggestion) => ({ type: "suggestion" as const, id: suggestion.id })),
            ...(input.lesson.evidence ?? [])
          ].slice(0, 20)
        })
        const experiment = yield* close(userId, id, {
          status: "done",
          verdict: input.verdict,
          ...(lesson === undefined ? {} : { lessonId: lesson.id })
        })
        return { experiment, state: (yield* stateOf(userId, experiment)).state }
      })

      const abandon = Effect.fn("Experiments.abandon")(function*(userId: UserId, id: ExperimentId) {
        return yield* close(userId, id, { status: "abandoned" })
      })

      const get = Effect.fn("Experiments.get")(function*(userId: UserId, id: ExperimentId) {
        const experiment = toExperiment(yield* rowOf(userId, id))
        return { experiment, state: (yield* stateOf(userId, experiment)).state }
      })

      const list = Effect.fn("Experiments.list")(function*(userId: UserId, query: {
        readonly account?: AccountId | undefined
        readonly status?: Experiment["status"] | undefined
      }) {
        if (query.account !== undefined) yield* accounts.get(userId, query.account)
        const rows = yield* db.select().from(experiments).where(and(
          eq(experiments.userId, userId as `user_${string}`),
          query.account === undefined ? undefined : eq(experiments.accountId, query.account as `account_${string}`),
          query.status === undefined ? undefined : eq(experiments.status, query.status)
        )).orderBy(desc(experiments.startedAt)).pipe(Effect.orDie)
        // Running first, then the newest.
        return rows.map(toExperiment).sort((a, b) => Number(b.status === "running") - Number(a.status === "running"))
      })

      return Experiments.of({ start, finish, abandon, get, list })
    })
  )
}
