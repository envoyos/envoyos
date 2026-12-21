/**
 * Versioned agent definitions and bounded execution requests.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { RunStatus, Submission, Template } from "@envoyos/sdk/Agents"
import { AgentId, modelName } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { privacy } from "./ai/Profiles.ts"
import { invocation } from "./Integrations.ts"
import { scheduleRule } from "./Workflows.ts"

const name = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/))

const text = Schema.NonEmptyString.check(Schema.isMaxLength(32768))

const bounded = (minimum: number, maximum: number) => Schema.Int.check(Schema.isBetween({ minimum, maximum }))

/**
 * A tool permission pins the exact app binding, revision and remote target.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const grant = Schema.Struct({
  binding: invocation.fields.binding,
  revision: invocation.fields.revision,
  operation: invocation.fields.operation,
  target: Schema.NonEmptyString.check(Schema.isMaxLength(2048))
})

/**
 * A delegation runs a previously approved child definition with a narrower grant set.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const delegation = Schema.Struct({
  agent: AgentId,
  revision: invocation.fields.revision,
  task: text
})

/**
 * Owner policy. Time values are milliseconds and maxCost is in millionths of a US dollar.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const definition = Schema.Struct({
  name: Template.fields.name,
  instructions: Template.fields.instructions,
  profile: modelName,
  privacy,
  memory: Schema.optionalKey(Schema.Boolean),
  skills: Schema.Array(name).check(Schema.isMaxLength(24)),
  setup: Schema.optionalKey(Schema.Array(name).check(Schema.isMaxLength(32))),
  grants: Schema.Array(grant).check(Schema.isMaxLength(32)),
  children: Schema.optionalKey(Schema.Array(delegation).check(Schema.isMaxLength(8))),
  parallelism: Schema.optionalKey(bounded(1, 4)),
  maxTurns: bounded(1, 64),
  maxTools: bounded(0, 32),
  maxCost: bounded(0, 1000000000),
  maxTokens: bounded(1, 65536),
  timeout: bounded(1000, 86400000),
  retention: bounded(60000, 2592000000),
  schedule: Schema.optionalKey(scheduleRule),
  event: Schema.optionalKey(name),
  automaticTask: Schema.optionalKey(text)
})

/**
 * A definition edit requires the current revision. Every edit invalidates previous execution authority.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const configure = Schema.Struct({
  app: name,
  definition,
  previous: Schema.optionalKey(Schema.Struct({ id: AgentId, revision: invocation.fields.revision }))
})

/**
 * Idempotent submission. A caller can narrow the definition to selected grants.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const submission = Schema.Struct({
  ...Submission.fields,
  grants: Schema.optionalKey(Schema.Array(grant).check(Schema.isMaxLength(32)))
})

/**
 * Stable run statuses for polling and live invalidation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const status = RunStatus
