/**
 * Worker policies: when an app's jobs may start and how many run at once.
 * @stability unstable
 * @since 0.0.1
 */
import { workerPolicy, WorkerStatus } from "@envoyos/protocol/Workflows"
import { Schema } from "effect"

/**
 * One app's policy and, when the server reports it, its dispatch state.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const WorkerPolicy = Schema.Struct({
  ...workerPolicy,
  app: Schema.String,
  name: Schema.String,
  dispatch: Schema.optionalKey(WorkerStatus)
})

/**
 * A decoded worker policy.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WorkerPolicy = typeof WorkerPolicy.Type

/**
 * The policy the owner saves.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const WorkerPolicyChange = Schema.Struct(workerPolicy)

/**
 * A decoded policy change.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WorkerPolicyChange = typeof WorkerPolicyChange.Type
