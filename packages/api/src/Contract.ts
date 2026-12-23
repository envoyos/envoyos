/**
 * Common HTTP identifiers and the error lists every group declares.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict, Invalid, Missing, PayloadTooLarge, RateLimited, Unavailable } from "@envoyos/sdk/Errors"
import { Schema } from "effect"

export { Uuid } from "@envoyos/sdk/Identifiers"

/**
 * Errors that ingress can answer on any endpoint before a handler runs.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const ingressErrors = [PayloadTooLarge, RateLimited, Unavailable] as const

/**
 * Errors a domain operation can raise on an authenticated endpoint. Security middleware declares its own errors, and a
 * group adds extras such as `Reauthorize` or `Budget` beside this list.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const operationErrors = [...ingressErrors, Invalid, Missing, Conflict] as const

/**
 * One page of a list read by cursor, newest first. `next` is the cursor to pass as `before` for the following page,
 * or `null` on the last page.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const cursorPage = <S extends Schema.Constraint>(item: S) =>
  Schema.Struct({ items: Schema.Array(item), next: Schema.NullOr(Schema.String) })

/**
 * An opaque `next` cursor from a `cursorPage`, passed back unchanged for the following page.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const pageCursor = Schema.String.check(Schema.isPattern(/^[\w-]{1,256}$/))
