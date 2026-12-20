/**
 * The retention pass: reads the owner's policy, prunes every registered target in batches and records each result.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { retentionRuns } from "@envoyos/database/schema/Retention"
import { defaultRetention, RetentionPolicy } from "@envoyos/protocol/Retention"
import * as Settings from "@envoyos/settings/Settings"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { Cause, Clock, Data, Effect, Metric, Option, Predicate, Schema } from "effect"

import { type Target, targets } from "./Targets.ts"

const batch = 500
const budget = 20_000
const day = 86_400_000

/**
 * What one target did in a pass. `complete` is false when the target hit its 20 s budget or failed. `failure` is the
 * error tag, `Defect` for an unexpected failure, or `null`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Outcome {
  readonly target: string
  readonly deleted: number
  readonly complete: boolean
  readonly failure: string | null
}

// Carries a dry run's count out of the transaction that rolls its deletes back.
class Rollback extends Data.TaggedError("Rollback")<{ readonly complete: boolean }> {}

const failureTag = (cause: Cause.Cause<unknown>) => {
  const error = Cause.findErrorOption(cause)
  if (Option.isSome(error) && Predicate.hasProperty(error.value, "_tag") && Predicate.isString(error.value._tag)) {
    return error.value._tag
  }

  return "Defect"
}

/**
 * Runs every target once and returns what each did. A target whose window is off, which is audit kept forever, is
 * skipped. Each target fails on its own: the pass reports the cause, records the error tag and moves on. A dry run
 * deletes inside a transaction it rolls back, so it counts what a real pass would delete, records nothing and updates
 * no metric. It skips remote targets, whose provider removals cannot roll back. It holds its row locks until each target finishes, so run it from the operator CLI only.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sweep = Effect.fn("Retention.sweep")(
  function*(registry: ReadonlyArray<Target>, options: { readonly dryRun?: boolean | undefined } = {}) {
    const db = yield* Database
    const stored = yield* db.transaction((tx) => Settings.ownerValue(tx, "retention"))
    const policy = stored ? yield* Schema.decodeUnknownEffect(RetentionPolicy)(stored.value) : defaultRetention

    const outcomes: Array<Outcome> = []
    for (const target of registry) {
      const { category, name, prune } = target
      if (options.dryRun && target.remote) continue

      const days = typeof category === "number" ? category / day : policy[category]
      if (days === null) continue

      const started = yield* Clock.currentTimeMillis
      const before = started - days * day
      let deleted = 0

      const batches = Effect.gen(function*() {
        while (true) {
          const removed = yield* prune(before, batch)
          deleted += removed

          if (removed < batch) return true
          if ((yield* Clock.currentTimeMillis) - started >= budget) return false
        }
      })

      const attempt = options.dryRun
        ? db.transaction(() => batches.pipe(Effect.flatMap((complete) => Effect.fail(new Rollback({ complete })))))
          .pipe(
            Effect.catchIf((error) => error instanceof Rollback, ({ complete }) => Effect.succeed(complete))
          )
        : batches

      const outcome: Outcome = yield* attempt.pipe(
        Effect.map((complete) => ({ target: name, deleted, complete, failure: null })),
        Effect.catchCause((cause) => {
          // Shutdown interrupts the pass. Recording it as this target's failure would hide that.
          if (Cause.hasInterruptsOnly(cause)) return Effect.failCause(cause)

          const failure = failureTag(cause)
          return reportCause(cause).pipe(
            Effect.andThen(Effect.logError("Retention.run failed")),
            Effect.annotateLogs({ target: name, failure }),
            Effect.as({ target: name, deleted, complete: false, failure })
          )
        })
      )
      outcomes.push(outcome)

      if (options.dryRun) continue

      const ranAt = yield* Clock.currentTimeMillis
      const status = { ranAt, deleted: outcome.deleted, complete: outcome.complete, failure: outcome.failure }
      yield* db.insert(retentionRuns).values({ target: name, ...status }).onConflictDoUpdate({
        target: retentionRuns.target,
        set: status
      })
      yield* Metric.update(
        Metric.withAttributes(Metric.counter("platform_retention_deleted_total", { incremental: true }), {
          target: name
        }),
        outcome.deleted
      )
    }

    if (!options.dryRun) {
      yield* Metric.update(
        Metric.gauge("platform_retention_incomplete"),
        outcomes.filter((outcome) => !outcome.complete).length
      )
    }

    return outcomes
  }
)

/**
 * The scheduled pass over every registered target. The scheduler runs it hourly.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const run = Effect.asVoid(sweep(targets))
