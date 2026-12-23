/**
 * Owner-defined automation plans. Values are references to named fields, never executable expressions.
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId, BindingId, operationName, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const id = Uuid
const label = Schema.NonEmptyString.check(Schema.isMaxLength(128))
const topic = Schema.NonEmptyString.check(Schema.isMaxLength(160))
const version = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))
const mapping = Schema.Record(Schema.String.check(Schema.isPattern(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)), label)
const stepId = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,31}$/))
const contractSchema = Schema.JsonObject.annotate({
  description: "Open by design: the operation's JSON Schema document."
})

/**
 * One step of an automation rule. `id` names the step within its rule, so a later step reads its output as
 * `<id>.<field>` and steps can be reordered without changing what a reference names. An `operation` step runs an
 * operation the app with manifest id `app` provides to automations, never an internal job. An `approval` step waits up
 * to `minutes` for the owner. Once approved, the rest of the rule must start within that window, and a step already
 * started finishes.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Step = Schema.Union([
  Schema.TaggedStruct("operation", { id: stepId, app: applicationId, operation: operationName, version, mapping }),
  Schema.TaggedStruct("approval", {
    id: stepId,
    minutes: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 }))
  }),
  Schema.TaggedStruct("notify", { id: stepId, title: label }),
  Schema.TaggedStruct("wait", {
    id: stepId,
    seconds: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 86400 }))
  }),
  Schema.TaggedStruct("scan", { id: stepId, collection: label, consent: Schema.Boolean }),
  Schema.TaggedStruct("ocr", { id: stepId, collection: label, consent: Schema.Boolean }),
  Schema.TaggedStruct("generate", {
    id: stepId,
    role: label,
    field: label,
    privacy: Schema.Literals(["private", "confidential"])
  }),
  Schema.TaggedStruct("connection", { id: stepId, binding: BindingId, revision: version, operation: label, mapping })
])

/**
 * An automation rule: the event it reacts to, its filter, budget and steps. `source` is the manifest id of the app
 * that publishes the event. Saving pins the publisher and release of every app the rule names, so a reinstall of the
 * same release keeps the rule and another publisher's app under the same id never matches it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Rule = Schema.Struct({
  name: label,
  source: applicationId,
  topic,
  version,
  filter: Schema.optionalKey(Schema.Struct({ field: label, equals: label })),
  daily: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 })),
  maxCost: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 2147483647 })),
  steps: Schema.Array(Step).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(16),
    Schema.makeFilter((steps) => new Set(steps.map((step) => step.id)).size === steps.length || "Duplicate step id")
  )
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
 * What a reviewed rule would do: the manifest ids of the apps it pins, its step kinds in order and its cost ceiling in
 * microdollars. Nothing is saved.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AutomationPreview = Schema.Struct({
  recipients: Schema.Array(applicationId),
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
 * The apps, provided operations and collections a rule may reference. Each app is named by its manifest id. An
 * operation's `risk` says whether it writes, and `approval: "always"` means the provider asks the owner on every run,
 * even without an approval step.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Inventory = Schema.Struct({
  apps: Schema.Array(Schema.Struct({
    id: applicationId,
    publisher: Schema.String,
    name: Schema.String,
    revision: version,
    grants: Schema.Array(Schema.String),
    events: Schema.Array(Schema.Struct({ name: topic, resource: label, version, fields: Schema.Array(label) })),
    operations: Schema.Array(Schema.Struct({
      name: operationName,
      version,
      title: Schema.String,
      risk: Schema.Literals(["read", "write"]),
      approval: Schema.optionalKey(Schema.Literal("always")),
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
