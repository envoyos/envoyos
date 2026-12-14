/**
 * Tool contracts use the referenced worker job's input and output schemas.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The issuer prefixes names with the installation slug and gates writes on approval.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Tools = Schema.Array(Schema.Struct({
  name: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_]{0,47}$/)),
  job: Schema.NonEmptyString,
  description: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
  risk: Schema.Literals(["read", "write"])
})).check(Schema.isMaxLength(64))
