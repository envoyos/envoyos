/**
 * Export only bounded operational fields. Never serialize request objects or Effect causes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Cause, Option, Schema } from "effect"

const codes: ReadonlySet<string> = new Set([
  "Invalid",
  "Missing",
  "Denied",
  "Forbidden",
  "Unauthorized",
  "Conflict",
  "NotFound",
  "Budget",
  "Unpriced",
  "Unavailable",
  "Limited",
  "Busy",
  "Temporary",
  "Unknown",
  "Malformed",
  "Interrupted",
  "Rejected",
  "Reauthorize",
  "TimeoutError",
  "StorageRejected",
  "InvalidJob",
  "Quota",
  "Expired",
  "InvalidRequest",
  "AuthorizationChanged",
  "SqlError",
  "DatabaseError",
  "ConnectionError",
  "AuthenticationError",
  "AuthorizationError",
  "SqlSyntaxError",
  "UniqueViolation",
  "ConstraintError",
  "DeadlockError",
  "SerializationError",
  "LockTimeoutError",
  "StatementTimeoutError",
  "UnknownError",
  "EffectDrizzleQueryError",
  "SchemaError",
  "RateLimited"
])

/**
 * Classify typed failures separately from defects and cancellation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const failureCode = (cause: Cause.Cause<unknown>) => {
  if (Cause.hasInterruptsOnly(cause)) return "Cancelled"
  if (Cause.hasDies(cause)) return "Defect"

  const error = Option.getOrUndefined(Cause.findErrorOption(cause))

  if (error && typeof error === "object") {
    const code = Object.getOwnPropertyDescriptor(error, "reason")?.value ??
      Object.getOwnPropertyDescriptor(error, "_tag")?.value

    if (typeof code === "string" && codes.has(code)) return code
  }

  return "Failed"
}

/**
 * Attribute keys that carry a record ID. They are kept only as UUIDs, link traces and logs to records and never become
 * metric labels.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const references = [
  "requestId",
  "operationId",
  "runId",
  "eventId",
  "deliveryId",
  "workerId",
  "decisionId",
  "installationId",
  "attemptId"
]

const validId = Schema.is(Uuid)

const counters: ReadonlySet<string> = new Set([
  "measuredMs",
  "durationMs",
  "status",
  "generation",
  "attempt",
  "retry",
  "port",
  "bytes",
  "count"
])
const dimensions: ReadonlySet<string> = new Set([
  "app",
  "role",
  "service",
  "subscriber",
  "provider",
  "method",
  "outcome",
  "signal",
  "result",
  "status",
  "operation",
  "reason"
])

/**
 * Discard nested values and free text before either log or trace export.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const fields = (entries: Iterable<readonly [string, unknown]>) => {
  const result: Record<string, string | number> = {}

  for (const [key, value] of entries) {
    if (typeof value === "number" && counters.has(key) && Number.isFinite(value)) {
      result[key] = value
      continue
    }

    if (typeof value !== "string" || /bot[0-9]+:/i.test(value)) continue

    if (key === "app" && validId(value)) {
      result.installationId = value
      continue
    }
    if (references.includes(key) && validId(value)) result[key] = value
    if ((key === "traceId" || key === "browser.trace_id") && /^[a-f0-9]{32}$/.test(value)) result[key] = value
    if (!dimensions.has(key) || key === "reason" && !codes.has(value)) continue

    if (key === "operation" ? /^[a-zA-Z0-9._:/-]{1,135}$/.test(value) : /^[a-zA-Z0-9_.-]{1,48}$/.test(value)) {
      result[key] = value
    }
  }

  return result
}

/**
 * Encode sanitized scalar fields using the OTLP JSON wire format.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const attributes = (record: Record<string, string | number>) =>
  Object.entries(record).map(([key, value]) => ({
    key,
    value: typeof value === "string" ? { stringValue: value } : { doubleValue: value }
  }))
