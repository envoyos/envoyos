/**
 * The tools that start and finish experiments: the weekly review's job.
 *
 * @since 0.0.1
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import { Arms, Experiment, ExperimentState, Variable } from "../experiments/Experiment.ts"
import { ExperimentId } from "../Ids.ts"
import { inline } from "./Parameters.ts"
import { AccountRef } from "./Shapes.ts"
import { ToolFailure } from "./ToolFailure.ts"

/**
 * `tide_experiment_start`: one question on one account, two or three arms of a tag or a time of day.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const ExperimentStart = Tool.make("tide_experiment_start", {
  description: "Start an experiment on an account: a question, a variable and 2 or 3 arms (time: morning, " +
    "afternoon, evening). Conflict experimentRunning: one runs (existingId).",
  parameters: Schema.Struct({
    account: AccountRef,
    question: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(280)),
    variable: Variable,
    arms: Arms,
    minPerArm: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 3, maximum: 30 }))),
    days: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 7, maximum: 60 })))
  }),
  success: Schema.Struct({ experiment: Experiment }),
  failure: ToolFailure
})

/**
 * `tide_experiment_finish`: the verdict in the agent's words, and a lesson for memory when it taught one.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const ExperimentFinish = Tool.make("tide_experiment_finish", {
  description: "Finish a running experiment with your verdict; lesson goes to memory with its posts as evidence.",
  parameters: Schema.Struct({
    id: inline(ExperimentId),
    verdict: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(1000)),
    lesson: Schema.optionalKey(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500)))
  }),
  success: Schema.Struct({ experiment: Experiment, state: ExperimentState }),
  failure: ToolFailure
})
