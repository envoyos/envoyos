/**
 * One resource measurement on the Resources page.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * A named measurement with the sample it came from. `values` holds several related measurements when a source
 * reports them together. `readings` is a recent series, which only preview supplies; the live screen collects its
 * own series as samples arrive.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const ResourceReading = Schema.Struct({
  name: Schema.String,
  panel: Schema.optional(Schema.String),
  value: Schema.optional(Schema.Number),
  values: Schema.optional(Schema.Record(Schema.String, Schema.Number)),
  scope: Schema.optional(Schema.String),
  freshness: Schema.optional(Schema.String),
  collectedAt: Schema.optional(Schema.NullOr(Schema.Number)),
  from: Schema.optional(Schema.Number),
  readings: Schema.optional(Schema.Array(Schema.Number))
})

/**
 * A decoded reading.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ResourceReading = typeof ResourceReading.Type
