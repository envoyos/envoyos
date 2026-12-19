/**
 * The model receives a prompt and can only propose display blocks.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/** @internal */
export const designRequest = Schema.Struct({
  key: Uuid,
  question: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(600))
})

/** @internal */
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

/** @internal */
export const designResult = Schema.Struct({
  title: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(64)),
  blocks: Schema.Array(Schema.Struct({
    kind: Schema.Literals(parts),
    label: Schema.NonEmptyString.check(Schema.isMaxLength(96)),
    value: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
  })).check(Schema.isMinLength(1), Schema.isMaxLength(8))
})
