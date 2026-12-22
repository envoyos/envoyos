/**
 * HTTP failures shared by every EnvoyOS endpoint. Each class carries its status, so servers and clients agree on one
 * mapping. `requestId` is optional everywhere: ingress fills it on responses it builds, and handlers leave it out.
 * `detail`, where present, is a short explanation from an upstream provider, with credentials and request content
 * removed, that clients may show as is.
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

import { Uuid } from "./Identifiers.ts"

const requestId = { requestId: Schema.optionalKey(Schema.String) }

const detail = { detail: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))) }

/**
 * The request or its state input is invalid, reported as HTTP 400. `field` names the rejected input and never echoes
 * its value.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Invalid extends Schema.TaggedError<Invalid>()(
  "Invalid",
  { ...requestId, ...detail, field: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(128))) },
  { httpApiStatus: 400 }
) {}

/**
 * No valid session or credential, reported as HTTP 401. Browser clients sign out on this error and on no other.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unauthorized extends Schema.TaggedError<Unauthorized>()("Unauthorized", requestId, {
  httpApiStatus: 401
}) {}

/**
 * A valid caller that a policy, grant, guest rule, kill switch or wrong share passphrase refuses, reported as HTTP 403.
 * The session stays signed in.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Forbidden
  extends Schema.TaggedError<Forbidden>()("Forbidden", { ...requestId, ...detail }, { httpApiStatus: 403 })
{}

/**
 * The owner must verify again before this action, reported as HTTP 403. The session stays signed in.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class FreshSignInRequired extends Schema.TaggedError<FreshSignInRequired>()("FreshSignInRequired", requestId, {
  httpApiStatus: 403
}) {}

/**
 * A connected account needs reconnecting, reported as HTTP 403. `connection` identifies the account when known. The
 * session stays signed in.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Reauthorize extends Schema.TaggedError<Reauthorize>()(
  "Reauthorize",
  { ...requestId, connection: Schema.optionalKey(Uuid) },
  { httpApiStatus: 403 }
) {}

/**
 * The resource does not exist or the caller cannot see it, reported as HTTP 404. Both cases answer the same, so
 * existence does not leak.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Missing extends Schema.TaggedError<Missing>()("Missing", requestId, { httpApiStatus: 404 }) {}

/**
 * A stale revision, a replay or a state transition that no longer applies, reported as HTTP 409. An idempotent write
 * sets `reason`: `KeyReused` means the key was sent with a different request, and `Duplicate` means the write itself
 * collided with an existing record.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Conflict extends Schema.TaggedError<Conflict>()(
  "Conflict",
  { ...requestId, reason: Schema.optionalKey(Schema.Literals(["KeyReused", "Duplicate"])) },
  { httpApiStatus: 409 }
) {}

/**
 * An upload cannot complete as sent, reported as HTTP 409. `Incomplete` means parts are missing, `Integrity` means the
 * content does not match its declared digest or size, and `Rejected` means the storage policy refused it.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UploadRejected extends Schema.TaggedError<UploadRejected>()(
  "UploadRejected",
  { ...requestId, reason: Schema.Literals(["Incomplete", "Integrity", "Rejected"]) },
  { httpApiStatus: 409 }
) {}

/**
 * The client is older than the server, or the bootstrap contract changed, reported as HTTP 409. Reload the app.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class StaleRelease extends Schema.TaggedError<StaleRelease>()("StaleRelease", requestId, {
  httpApiStatus: 409
}) {}

/**
 * The request body exceeds the endpoint's byte limit, reported as HTTP 413.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PayloadTooLarge extends Schema.TaggedError<PayloadTooLarge>()("PayloadTooLarge", requestId, {
  httpApiStatus: 413
}) {}

/**
 * A storage quota refuses the write, reported as HTTP 413.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class QuotaExceeded extends Schema.TaggedError<QuotaExceeded>()("QuotaExceeded", requestId, {
  httpApiStatus: 413
}) {}

/**
 * The budget that blocked a call. `resetsAt` is in Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BudgetConstraint = Schema.Struct({
  id: Uuid,
  kind: Schema.Literals(["paused", "perRequest", "spend", "requests", "tokens"]),
  period: Schema.Literals(["day", "week", "month"]),
  resetsAt: Schema.Int
})

/**
 * An AI budget refuses the call or cannot price it, reported as HTTP 402. `constraint` names the blocking budget
 * without exposing another application's usage.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Budget extends Schema.TaggedError<Budget>()(
  "Budget",
  { ...requestId, constraint: Schema.optionalKey(BudgetConstraint) },
  { httpApiStatus: 402 }
) {}

/**
 * Too many requests, reported as HTTP 429. `retryAfter` is in whole seconds, from 1 to 3600. Ingress also sets the
 * `retry-after` header.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class RateLimited extends Schema.TaggedError<RateLimited>()(
  "RateLimited",
  {
    ...requestId,
    ...detail,
    retryAfter: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 3600 })))
  },
  { httpApiStatus: 429 }
) {}

/**
 * A provider returned a response the platform cannot use, reported as HTTP 502.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Malformed extends Schema.TaggedError<Malformed>()("Malformed", requestId, { httpApiStatus: 502 }) {}

/**
 * A temporary failure, reported as HTTP 503. Retry later.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unavailable
  extends Schema.TaggedError<Unavailable>()("Unavailable", { ...requestId, ...detail }, { httpApiStatus: 503 })
{}
