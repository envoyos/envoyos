/**
 * Inspect a policy before submitting a task to its exact revision.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Effect, Schema } from "effect"

import { capability } from "./Capability.ts"
import { AgentId, AgentRunId } from "./Identifiers.ts"
import { type ServiceError, ServiceReason } from "./Intelligence.ts"

const name = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/))

/**
 * A signed starting point for an owner review. Operations are suggestions and grant no access.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Template = Schema.Struct({
  name,
  description: Schema.NonEmptyString.check(Schema.isMaxLength(512), Schema.isPattern(/\S/)),
  instructions: Schema.NonEmptyString.check(Schema.isMaxLength(32768), Schema.isPattern(/\S/)),
  operations: Schema.optionalKey(
    Schema.Array(capability).check(
      Schema.isMaxLength(32),
      Schema.makeFilter((items) => new Set(items).size === items.length || "Duplicate operation")
    )
  )
})

/**
 * Tool destinations, limits in microdollars and milliseconds, and current owner switches.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Preflight = Schema.Struct({
  id: AgentId,
  name: Schema.String,
  revision: Schema.Int,
  paused: Schema.Boolean,
  profile: Schema.String,
  maxCost: Schema.Int,
  maxTurns: Schema.Int,
  maxTools: Schema.Int,
  timeout: Schema.Int,
  privacy: Schema.String,
  memory: Schema.Boolean,
  children: Schema.Int,
  tools: Schema.Array(
    Schema.Struct({ operation: Schema.String, target: Schema.String, risk: Schema.String, approval: Schema.Boolean })
  )
})

/**
 * Stable run statuses for polling and live invalidation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RunStatus = Schema.Literals([
  "queued",
  "waiting_children",
  "running",
  "waiting_approval",
  "completed",
  "failed",
  "cancelled",
  "timed_out"
])

/**
 * Idempotent submission to the definition revision the caller inspected. Reuse the key on retry.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Submission = Schema.Struct({
  key: name,
  task: Schema.NonEmptyString.check(Schema.isMaxLength(32768)),
  revision: Schema.Int.check(Schema.isGreaterThan(0))
})

/**
 * Poll the run until it completes, fails, times out or is cancelled.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Run = Schema.Struct({
  id: AgentRunId,
  status: RunStatus,
  cost: Schema.Int,
  answer: Schema.NullOr(Schema.String),
  steps: Schema.Array(
    Schema.Struct({ kind: Schema.String, created: Schema.Int, operation: Schema.NullOr(Schema.String) })
  )
})

/**
 * The reasons an `Agents` call fails with: a bad identifier, a missing or changed run, a refusal, an unclassified
 * failure or a malformed answer.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentReason = ServiceReason.pick([
  "Invalid",
  "Missing",
  "Conflict",
  "Denied",
  "Limited",
  "Unavailable",
  "Unknown",
  "Malformed"
])

type AgentError = ServiceError<typeof AgentReason.Type>

/**
 * The application can only invoke owner-approved definitions.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Agents extends Context.Service<Agents, {
  readonly list: Effect.Effect<ReadonlyArray<typeof Preflight.Type>, AgentError>
  readonly submit: (
    id: AgentId,
    input: typeof Submission.Type
  ) => Effect.Effect<{ readonly id: AgentRunId; readonly status: typeof RunStatus.Type }, AgentError>
  readonly inspect: (id: AgentRunId) => Effect.Effect<typeof Run.Type, AgentError>
  readonly cancel: (
    id: AgentRunId
  ) => Effect.Effect<{ readonly id: AgentRunId; readonly status: typeof RunStatus.Type }, AgentError>
}>()("@envoyos/sdk/Agents") {}
