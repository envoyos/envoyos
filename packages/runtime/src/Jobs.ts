/**
 * Owner-session and leased worker job operations. Worker credentials never enter the browser.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import { Failure, ServiceError } from "@envoyos/sdk/Intelligence"
import { JobReason, Result, type ScheduleRule, type Submission, type Timer, TimerStatus } from "@envoyos/sdk/Jobs"
import { Effect, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

const invoke = Effect.fnUntraced(function*(resource: string, payload: Schema.Json) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("jobs.run", resource, payload).pipe(
    Effect.mapError((error) => new ServiceError({ reason: error instanceof AccessDenied ? "Denied" : "Unavailable" }))
  )
  if (Schema.is(Failure)(value)) {
    return yield* new ServiceError({ reason: Schema.is(JobReason)(value.failure) ? value.failure : "Unavailable" })
  }

  return value
})

const decode = Schema.decodeUnknownEffect(Result)

/**
 * Reuse the submission key and input for transport retries.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submit = (request: typeof Submission.Type) =>
  invoke(request.job, { _tag: "Submit", request }).pipe(Effect.flatMap(decode))

/**
 * Inspect the current generation and committed output.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = (id: string) => invoke(id, { _tag: "Inspect" }).pipe(Effect.flatMap(decode))

/**
 * Cancel the run and prevent further renewals.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancel = (id: string) =>
  invoke(id, { _tag: "Cancel" }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.Literal(true))), Effect.asVoid)

type Request = typeof Timer.Type
const status = Schema.decodeUnknownEffect(TimerStatus)

/**
 * Preview up to five UTC instants using the same calendar policy as Core.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const previewSchedule = (rule: typeof ScheduleRule.Type) =>
  invoke("preview", { _tag: "PreviewTimer", rule }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(Schema.Int)))
  )

/**
 * Schedule one delivery at a UTC millisecond instant. Expiry is measured from that instant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const schedule = ({ at, ...request }: Omit<Request, "rule" | "misfire" | "expiresAfterMs"> & {
  readonly at: number
  readonly misfire: "skip" | "catch_up_once"
  readonly expiresAfterMs: number
}) =>
  invoke(request.job, { _tag: "Register", timer: { ...request, rule: { kind: "once", at } } }).pipe(
    Effect.flatMap(status)
  )

/**
 * Register a calendar or interval schedule once per stable application key.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const recurring = (timer: Request & { readonly rule: Exclude<Request["rule"], { kind: "once" }> }) =>
  invoke(timer.job, { _tag: "Register", timer }).pipe(Effect.flatMap(status))

/**
 * Replace a timer only if its current revision matches. Pending old assignments lose authority.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const replaceSchedule = (timer: Request, revision: number) =>
  invoke(timer.job, { _tag: "Replace", timer, revision }).pipe(Effect.flatMap(status))

/**
 * Read the current timer revision, cursor and most recent skip.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspectSchedule = (key: string) => invoke(key, { _tag: "InspectTimer", key }).pipe(Effect.flatMap(status))

/**
 * Cancel a timer by key and expected revision, fencing any earlier occurrence.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancelSchedule = (key: string, revision: number) =>
  invoke(key, { _tag: "CancelTimer", key, revision }).pipe(Effect.flatMap(status))
