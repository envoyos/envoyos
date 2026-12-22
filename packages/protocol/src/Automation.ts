/**
 * Owner-defined automation plans. Values are references to named fields, never executable expressions.
 * @stability unstable
 * @since 0.0.1
 */
import { BindingId, operationName, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const id = Uuid
const label = Schema.NonEmptyString.check(Schema.isMaxLength(128))
const topic = Schema.NonEmptyString.check(Schema.isMaxLength(160))
const version = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))
const mapping = Schema.Record(Schema.String.check(Schema.isPattern(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)), label)
const contractSchema = Schema.JsonObject.annotate({
  description: "Open by design: the operation's JSON Schema document."
})

/**
 * One step of an automation rule. An `operation` step runs an operation the app provides to automations, never an
 * internal job.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Step = Schema.Union([
  Schema.TaggedStruct("operation", { app: id, operation: operationName, version, mapping }),
  Schema.TaggedStruct("approval", { minutes: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 })) }),
  Schema.TaggedStruct("notify", { title: label }),
  Schema.TaggedStruct("wait", { seconds: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 86400 })) }),
  Schema.TaggedStruct("scan", { collection: label, consent: Schema.Boolean }),
  Schema.TaggedStruct("ocr", { collection: label, consent: Schema.Boolean }),
  Schema.TaggedStruct("generate", { role: label, field: label, privacy: Schema.Literals(["private", "confidential"]) }),
  Schema.TaggedStruct("connection", { binding: BindingId, revision: version, operation: label, mapping })
])

/**
 * An automation rule: the event it reacts to, its filter, budget and steps.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Rule = Schema.Struct({
  name: label,
  source: id,
  topic,
  version,
  filter: Schema.optionalKey(Schema.Struct({ field: label, equals: label })),
  daily: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 })),
  maxCost: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2147483647 })),
  steps: Schema.Array(Step).check(Schema.isMinLength(1), Schema.isMaxLength(16))
})

/**
 * An owner change to an automation rule. Writes carry the revision they replace.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Change = Schema.Union([
  Schema.TaggedStruct("save", { id: Schema.optionalKey(id), revision: Schema.Int, definition: Rule }),
  Schema.TaggedStruct("preview", { definition: Rule }),
  Schema.TaggedStruct("pause", { id, paused: Schema.Boolean, revision: version }),
  Schema.TaggedStruct("decide", { id, approve: Schema.Boolean, step: Schema.Int }),
  Schema.TaggedStruct("replay", { id }),
  Schema.TaggedStruct("start", { id, event: id })
])

/**
 * What a reviewed rule would do: the installations it pins, its step kinds in order and its cost ceiling in
 * microdollars. Nothing is saved.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AutomationPreview = Schema.Struct({
  recipients: Schema.Array(id),
  steps: Schema.Array(Schema.Literals(Step.members.map((member) => member.fields._tag.schema.literal))),
  maxCost: Rule.fields.maxCost
})

/**
 * The answer to a rule change: the preview for `preview`, otherwise the ID of the rule or execution it changed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ChangeResult = Schema.Union([AutomationPreview, Schema.Struct({ id })])

/**
 * The apps, provided operations and collections a rule may reference.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Inventory = Schema.Struct({
  apps: Schema.Array(Schema.Struct({
    id,
    name: Schema.String,
    revision: version,
    grants: Schema.Array(Schema.String),
    events: Schema.Array(Schema.Struct({ name: topic, resource: label, version, fields: Schema.Array(label) })),
    operations: Schema.Array(Schema.Struct({
      name: operationName,
      version,
      title: Schema.String,
      input: contractSchema,
      output: contractSchema
    })),
    connections: Schema.Array(
      Schema.Struct({
        binding: BindingId,
        revision: version,
        slot: Schema.String,
        operation: Schema.String,
        input: Schema.JsonObject.annotate({
          description: "Open by design: operation input, checked against the operation's input schema."
        })
      })
    ),
    collections: Schema.Array(label),
    roles: Schema.Array(label)
  })),
  definitions: Schema.Array(Schema.Struct({ id, revision: version, paused: Schema.Boolean, definition: Rule })),
  recent: Schema.Array(Schema.Struct({
    id,
    rule: id,
    event: id,
    revision: version,
    created: Schema.Int,
    due: Schema.Int,
    trace: Schema.String,
    step: Schema.Int,
    state: Schema.String,
    cost: Schema.Int,
    history: Schema.Array(
      Schema.Struct({
        step: Schema.Int,
        at: Schema.Int,
        outcome: Schema.String,
        reference: Schema.optionalKey(Schema.String)
      })
    )
  }))
})
