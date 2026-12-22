/**
 * The model receives a prompt and can only propose display blocks.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * A request to design a widget from a question. `key` makes the request idempotent.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DesignRequest = Schema.Struct({
  key: Uuid,
  question: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(600))
})

/**
 * The block kinds a designed widget may use.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const parts = [
  "text",
  "checkbox",
  "toggle",
  "ring",
  "progress",
  "slider",
  "time",
  "date",
  "inbox",
  "approvals",
  "runs"
] as const

/**
 * A designed widget: its title and blocks.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DesignResult = Schema.Struct({
  title: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(64)),
  blocks: Schema.Array(Schema.Struct({
    kind: Schema.Literals(parts),
    label: Schema.NonEmptyString.check(Schema.isMaxLength(96)),
    value: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
  })).check(Schema.isMinLength(1), Schema.isMaxLength(8))
})
