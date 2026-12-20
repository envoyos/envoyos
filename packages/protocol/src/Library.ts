/**
 * Versioned instructions and owner-controlled memories.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const name = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/))

const body = Schema.NonEmptyString.check(Schema.isMaxLength(32768))

const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const instructionSchema = Schema.JsonObject.annotate({
  description: "Open by design: a JSON Schema document for the instruction's input or output."
})

/**
 * Instruction revisions belong to the platform owner and an explicit application audience.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const instruction = Schema.Struct({
  kind: Schema.Literals(["skill", "prompt", "instructions"]),
  name,
  description: Schema.NonEmptyString.check(Schema.isMaxLength(500)),
  revision,
  enabled: Schema.Boolean,
  scope: Schema.Literals(["system", "personal", "application", "agent", "run"]),
  apps: Schema.Array(name).check(Schema.isMinLength(1)),
  target: Schema.optionalKey(name),
  content: body,
  references: Schema.optionalKey(Schema.Array(name)),
  capabilities: Schema.optionalKey(Schema.Array(name)),
  profiles: Schema.optionalKey(Schema.Array(name)),
  input: Schema.optionalKey(instructionSchema),
  output: Schema.optionalKey(instructionSchema)
})

/**
 * Memory is opt-in. Inferred entries must be confirmed separately.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const memory = Schema.Struct({
  app: name,
  scope: Schema.Literals([
    "working",
    "conversation",
    "personal",
    "application",
    "project",
    "agent",
    "episodic",
    "semantic"
  ]),
  target: Schema.optionalKey(name),
  category: name,
  content: body,
  source: Schema.NonEmptyString.check(Schema.isMaxLength(500)),
  confidence: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
  inferred: Schema.Boolean,
  pinned: Schema.Boolean,
  expires: Schema.optionalKey(Schema.Int),
  id: Schema.optionalKey(Uuid),
  revision
})

/**
 * A stored memory as the owner reviews it. `confirmed` is false for an inferred entry the owner has not confirmed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryRecord = Schema.Struct({ ...memory.fields, id: Uuid, confirmed: Schema.Boolean })

/**
 * The saved revision of a memory.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemorySaved = Schema.Struct({ id: Uuid, revision, confirmed: Schema.Boolean })

/**
 * Explicit actions use the last observed version to prevent stale approvals.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const action = Schema.Struct({ revision, action: Schema.Literals(["confirm", "delete", "pin", "unpin"]) })

/**
 * The action applied to a memory.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryChanged = Schema.Struct({ id: Uuid, action: action.fields.action })

/**
 * Scoped context references never select a different app.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const selection = Schema.Struct({
  memory: Schema.optionalKey(Schema.Boolean),
  skills: Schema.Array(name).check(Schema.isMaxLength(16)),
  prompt: Schema.optionalKey(name),
  agent: Schema.optionalKey(name),
  run: Schema.optionalKey(name),
  project: Schema.optionalKey(name),
  conversation: Schema.optionalKey(name)
})
