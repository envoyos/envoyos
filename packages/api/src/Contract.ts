/**
 * Common HTTP identifiers, failure responses and error lists.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict, Invalid, Missing, PayloadTooLarge, RateLimited, Unavailable } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * Schema for UUIDs in paths and payloads. The SDK owns it as `Identifiers.Uuid`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const uuid = Uuid

/**
 * Invalid request fields, reported as HTTP 400.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const invalid = Schema.TaggedStruct("Invalid", {}).annotate({ httpApiStatus: 400 })

/**
 * A missing, expired or revoked session, reported as HTTP 401. Browser clients sign out on this response.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const unauthorized = Schema.TaggedStruct("Unauthorized", {}).annotate({ httpApiStatus: 401 })

/**
 * A valid session that a policy, grant or kill switch refuses, reported as HTTP 403. The session stays signed in.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const forbidden = Schema.TaggedStruct("Forbidden", {}).annotate({ httpApiStatus: 403 })

/**
 * A connected account that the owner must reconnect, reported as HTTP 403. The session stays signed in.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const reauthorize = Schema.TaggedStruct("Reauthorize", {}).annotate({ httpApiStatus: 403 })

/**
 * An incompatible revision or replay, reported as HTTP 409.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const conflict = Schema.TaggedStruct("Conflict", {}).annotate({ httpApiStatus: 409 })

/**
 * The request body exceeds the endpoint's byte limit.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const payloadTooLarge = Schema.TaggedStruct("PayloadTooLarge", { requestId: Schema.String }).annotate({
  httpApiStatus: 413
})

/**
 * A caller has exceeded a service limit, reported as HTTP 429.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const limited = Schema.TaggedStruct("Limited", {}).annotate({ httpApiStatus: 429 })

/**
 * A temporary service failure, reported as HTTP 503.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const unavailable = Schema.TaggedStruct("Unavailable", {}).annotate({ httpApiStatus: 503 })

/**
 * Workflow responses that distinguish missing resources from conflicting transitions.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const workflowErrors = [
  invalid,
  unauthorized,
  forbidden,
  Schema.TaggedStruct("Missing", {}).annotate({ httpApiStatus: 404 }),
  conflict,
  unavailable
]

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
