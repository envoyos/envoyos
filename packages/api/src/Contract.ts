/**
 * Common HTTP identifiers and the error lists every group declares.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict, Invalid, Missing, PayloadTooLarge, RateLimited, Unavailable } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"

/**
 * Schema for UUIDs in paths and payloads. The SDK owns it as `Identifiers.Uuid`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const uuid = Uuid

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
