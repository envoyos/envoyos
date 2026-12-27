/**
 * The new workflow dialog's values and the workflow they save.
 * @stability unstable
 * @since 0.0.1
 */
import { SaveFlow } from "@envoyos/protocol/Integrations"
import { Schema, SchemaGetter } from "effect"

const triggers = {
  manual: { kind: "manual" },
  hourly: { kind: "interval", everyMs: 3_600_000 },
  daily: { kind: "interval", everyMs: 86_400_000 }
} as const

/**
 * When a workflow runs: on demand, on an interval, or after an event.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const FlowSchedule = Schema.Literals([
  "manual",
  "hourly",
  "daily",
  "webhook.received",
  "storage.upload.completed",
  "sync.updated"
])

/**
 * Each schedule in the owner's words.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const flowSchedules: ReadonlyArray<{ readonly id: typeof FlowSchedule.Type; readonly name: string }> = [
  { id: "manual", name: "When I run it" },
  { id: "hourly", name: "Every hour" },
  { id: "daily", name: "Every day" },
  { id: "webhook.received", name: "When a webhook arrives" },
  { id: "storage.upload.completed", name: "When the app finishes an upload" },
  { id: "sync.updated", name: "When the app finishes a sync" }
]

/**
 * What the dialog's inputs hold. `app` is the app of the first step, and every step must belong to it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const FlowFormValues = Schema.Struct({
  name: Schema.String,
  app: Schema.String,
  receipts: Schema.Array(Schema.String),
  schedule: FlowSchedule,
  onFailure: SaveFlow.fields.onFailure
})

/**
 * The decoded type of `FlowFormValues`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FlowFormValues = typeof FlowFormValues.Type

/**
 * Values to the `saveFlow` payload for the workflow `id`. Each issue sits on the field it names.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { flowForm } from "./features/connections/model/flowForm.ts"
 *
 * Schema.decodeUnknownResult(flowForm(id))({ ...values, receipts: [receipt, receipt] }) // fails on receipts
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const flowForm = (id: string) =>
  Schema.Struct({
    name: Schema.String.check(
      Schema.makeFilter((text) =>
        text.trim() !== "" && text.trim().length <= 128 || "Enter a name of up to 128 characters."
      )
    ),
    app: Schema.String.check(Schema.makeFilter((text) => text !== "" || "Choose a first step to set the app.")),
    receipts: Schema.Array(Schema.String).check(Schema.makeFilter((receipts) => {
      if (!receipts.length) return "Add at least one step."
      if (receipts.length > 20) return "Use up to 20 steps."

      return new Set(receipts).size === receipts.length || "Each call can be one step only."
    })),
    schedule: FlowSchedule,
    onFailure: SaveFlow.fields.onFailure
  }).pipe(
    Schema.decodeTo(SaveFlow, {
      decode: SchemaGetter.transform((values) => ({
        id,
        name: values.name.trim(),
        receipts: values.receipts,
        // Saving is the owner's consent: the dialog says the calls run in the background.
        background: true as const,
        onFailure: values.onFailure,
        trigger: values.schedule === "manual" || values.schedule === "hourly" || values.schedule === "daily"
          ? triggers[values.schedule]
          : {
            kind: "event" as const,
            event: values.schedule,
            app: values.schedule === "webhook.received" ? "system" : values.app
          }
      })),
      encode: SchemaGetter.transform((flow) => ({
        name: flow.name,
        app: flow.trigger.kind === "event" ? flow.trigger.app : "",
        receipts: flow.receipts,
        schedule: flow.trigger.kind === "event"
          ? flow.trigger.event
          : flow.trigger.kind === "manual"
          ? "manual" as const
          : flow.trigger.kind === "interval" && flow.trigger.everyMs === triggers.hourly.everyMs
          ? "hourly" as const
          : "daily" as const,
        onFailure: flow.onFailure
      }))
    })
  )
