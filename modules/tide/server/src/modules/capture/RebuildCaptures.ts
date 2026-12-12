import type { RebuildId, UserId } from "@envoyos/tide-domain/Ids"
import * as Cause from "effect/Cause"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as Workflow from "effect/workflow/Workflow"
import { measuredWorkflow } from "../../platform/engine/Measured.ts"
import { Rebuilds } from "./Rebuilds.ts"

/**
 * A rebuild reads this many captures per step: a restart carries on from the last step done.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SLICE = 25

/**
 * A rebuild, keyed by the rebuild: its captures read again a slice at a time (each slice a step the engine remembers,
 * so a restart carries on from the next), `pauseMs` apart so a large rebuild never crowds out live captures; or, for a
 * dry run, its sample read in rolled-back transactions. Run on the `ingest` group. Its handler is
 * `RebuildCapturesLive`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const RebuildCaptures = Workflow.make("tide.RebuildCaptures", {
  payload: { userId: Schema.String, rebuildId: Schema.String, pauseMs: Schema.Int },
  idempotencyKey: ({ rebuildId }) => rebuildId
})

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const RebuildCapturesLive = RebuildCaptures.toLayer(
  Effect.fnUntraced(function*({ pauseMs, rebuildId, userId }) {
    const rebuilds = yield* Rebuilds
    const user = userId as UserId
    const id = rebuildId as RebuildId

    const plan = yield* Activity.make({
      name: "plan",
      success: Schema.NullOr(Schema.Struct({ total: Schema.Int, dryRun: Schema.Boolean })),
      execute: Effect.map(
        rebuilds.get(user, id),
        (rebuild) => rebuild === undefined ? null : { total: rebuild.total, dryRun: rebuild.dryRun }
      )
    })
    if (plan === null) return

    const steps = Effect.gen(function*() {
      if (plan.dryRun) {
        yield* Activity.make({ name: "dry-run", execute: rebuilds.dryRun(user, id) })
        return
      }
      for (let start = 0; start < plan.total; start += SLICE) {
        yield* Activity.make({
          name: `slice-${start}`,
          execute: rebuilds.runSlice(user, id, start, SLICE, Duration.millis(pauseMs))
        })
      }
    })
    const error = yield* steps.pipe(
      Effect.as(null),
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause) ? Effect.failCause(cause) : Effect.succeed(Cause.pretty(cause).slice(0, 1000))
      )
    )
    yield* Activity.make({ name: "finish", execute: rebuilds.finish(user, id, error) })
  }, measuredWorkflow("RebuildCaptures"))
)
