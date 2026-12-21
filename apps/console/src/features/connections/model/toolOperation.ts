/**
 * The operation catalogue and tool call receipts as the Console reads them.
 * @stability unstable
 * @since 0.0.1
 */
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * One operation a provider offers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const ToolOperation = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  provider: Schema.String,
  target: Schema.String,
  risk: Schema.String,
  approval: Schema.Boolean
})

/**
 * The decoded type of `ToolOperation`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ToolOperation = typeof ToolOperation.Type

/**
 * The receipt of one tool call. `source` is `owner` for calls made from the Console.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Execution = Schema.Struct({
  id: Schema.String,
  app: Schema.String,
  binding: BindingId,
  connection: Schema.String,
  operation: Schema.String,
  state: Schema.String,
  started: Schema.Number,
  target: Schema.optionalKey(Schema.String),
  source: Schema.optionalKey(Schema.String),
  digest: Schema.optionalKey(Schema.String)
})

/**
 * The decoded type of `Execution`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Execution = typeof Execution.Type
