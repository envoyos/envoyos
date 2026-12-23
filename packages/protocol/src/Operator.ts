/**
 * The failure envelope the server operator writes as the last stdout line before it exits non-zero, so the host can
 * tell the owner why Core refused a request.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Why an operator request failed.
 *
 * - `code` is the refusing error's tag (`Conflict`, `Invalid`, `Forbidden`, `FreshSignInRequired`, ...), the domain
 *   reason of a reasoned error (for example `Unsupported` from a release), or one of the operator's own codes:
 *   `Failed` for an unexpected failure, `TooLarge` and `Malformed` for a request that cannot be read.
 * - `reason` is the refusal's own reason literal, for example `Publisher` on a `Conflict`.
 * - `detail` is an owner-safe next step from Core. `field` names the rejected input.
 *
 * None of them ever carries a secret, a token or user data.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OperatorFailure = Schema.Struct({
  error: Schema.Struct({
    code: Schema.String.check(Schema.isMaxLength(64)),
    reason: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(64))),
    detail: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
    field: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(128)))
  })
})

/**
 * The decoded failure envelope.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OperatorFailure = typeof OperatorFailure.Type
