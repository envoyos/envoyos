import { recordAttempt, scheduled } from "@envoyos/database/Workloads"
import * as Cause from "effect/Cause"
import * as ClusterCron from "effect/cluster/ClusterCron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"

/**
 * `ClusterCron.make` in the `scheduler` group (unless `options` says), each run logged: its name, how long it took
 * and, when it failed, why.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const measuredCron = <E, R>(options: Parameters<typeof ClusterCron.make<E, R>>[0]) =>
  Object.assign(
    ClusterCron.make({
      shardGroup: "scheduler",
      ...options,
      name: "tide." + options.name,
      execute: scheduled(
        "tide",
        "tide." + options.name,
        Effect.gen(function*() {
          const [took, exit] = yield* Effect.timed(Effect.exit(options.execute))
          const seconds = Duration.toSeconds(took)
          if (Exit.isSuccess(exit)) yield* Effect.logDebug("Cron ran", { cron: options.name, seconds })
          else yield* Effect.logError("Cron failed", { cron: options.name, seconds }, exit.cause)
          return yield* exit
        })
      ).pipe(Effect.withSpan("Schedules.execute", { attributes: { app: "tide", operation: "tide." + options.name } }))
    }),
    { schedule: { name: "tide." + options.name, cron: options.cron } }
  )

/**
 * A workflow's body with each run of it logged: `done`, `failed`, or `suspended` when it stops to wait (a durable
 * sleep) and resumes later as another run.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const measuredWorkflow = (workflow: string) => <A, E, R>(body: Effect.Effect<A, E, R>) =>
  Effect.gen(function*() {
    const [took, exit] = yield* Effect.timed(Effect.exit(recordAttempt("tide", "tide." + workflow, "workflow", body)))
    const outcome = Exit.isSuccess(exit) ? "done" : Cause.hasInterruptsOnly(exit.cause) ? "suspended" : "failed"
    yield* Effect.logDebug("Workflow ran", { workflow, outcome, seconds: Duration.toSeconds(took) })
    return yield* exit
  })
