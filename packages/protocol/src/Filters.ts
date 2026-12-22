/**
 * Wire contract for turning a plain-language question into table filter rules.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const field = Schema.String.check(Schema.isPattern(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/))
const value = Schema.NonEmptyString.check(Schema.isMaxLength(256))

/**
 * Only the question and the available field names leave the browser.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const filterRequest = Schema.Struct({
  key: Uuid,
  question: Schema.NonEmptyString.check(Schema.isMaxLength(500)),
  fields: Schema.Array(field).check(Schema.isMinLength(1), Schema.isMaxLength(64)),
  dates: Schema.Array(field).check(Schema.isMaxLength(32))
})

/**
 * Rules over the requested fields. `any` joins them with OR instead of AND.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const filterResult = Schema.Struct({
  any: Schema.Boolean,
  rules: Schema.Array(
    Schema.Struct({
      field,
      exclude: Schema.Boolean,
      values: Schema.Array(value).check(Schema.isMinLength(1), Schema.isMaxLength(20))
    })
  ).check(Schema.isMaxLength(12))
})
