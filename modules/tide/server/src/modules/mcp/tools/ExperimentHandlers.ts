import { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import { ExperimentFinish, ExperimentStart } from "@envoyos/tide-domain/tools/ExperimentTools"
import * as Toolkit from "effect/ai/Toolkit"
import * as Effect from "effect/Effect"
import { Experiments } from "../../experiments/Experiments.ts"
import { References } from "../References.ts"

/**
 * `tide_experiment_start` and `tide_experiment_finish`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ExperimentWrites = Toolkit.make(
  ExperimentStart.addDependency(ToolCaller),
  ExperimentFinish.addDependency(ToolCaller)
)

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ExperimentHandlers = ExperimentWrites.toLayer(Effect.gen(function*() {
  const experiments = yield* Experiments
  const references = yield* References

  return ExperimentWrites.of({
    tide_experiment_start: Effect.fnUntraced(function*({ account, ...input }) {
      const caller = yield* ToolCaller
      const { id } = yield* references.account(caller.userId, account)
      return { experiment: yield* experiments.start(caller.userId, { account: id, ...input }, caller.origin) }
    }),
    tide_experiment_finish: Effect.fnUntraced(function*({ id, lesson, verdict }) {
      const caller = yield* ToolCaller
      const { experiment } = yield* experiments.get(caller.userId, id)
      return yield* experiments.finish(caller.userId, id, {
        verdict,
        ...(lesson === undefined ? {} : {
          lesson: {
            scope: "account",
            kind: "lesson",
            account: experiment.accountId,
            text: lesson,
            source: "outcome"
          }
        })
      }, caller.origin)
    })
  })
}))
