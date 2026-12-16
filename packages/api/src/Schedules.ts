/**
 * Calendar and interval schedule management.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { scheduleRule } from "@envoyos/protocol/Workflows"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { uuid, workflowErrors } from "./Contract.ts"

const params = { id: uuid }
const revision = Schema.Int.check(Schema.isGreaterThan(0))
const target = { app: Schema.NonEmptyString, job: Schema.NonEmptyString, input: Schema.Unknown, rule: scheduleRule }
const misfire = Schema.Literals(["skip", "catch_up_once", "catch_up_all"])
const catchUpLimit = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 }))
const definition = {
  ...target,
  expiresAfterMs: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 31536000000 }))),
  misfire: Schema.optionalKey(misfire),
  catchUpLimit: Schema.optionalKey(catchUpLimit),
  allowOverlap: Schema.optionalKey(Schema.Boolean)
}
const schedule = Schema.Struct({
  ...target,
  id: uuid,
  revision,
  misfire,
  catchUpLimit,
  allowOverlap: Schema.Boolean,
  paused: Schema.Boolean,
  deleted: Schema.Boolean,
  retrySafe: Schema.optionalKey(Schema.Boolean),
  declared: Schema.Boolean,
  expiresAfterMs: Schema.NullOr(Schema.Int),
  lastSkippedAt: Schema.NullOr(Schema.Int),
  skipReason: Schema.NullOr(Schema.String),
  nextAt: Schema.NullOr(Schema.Int)
})
const occurrence = Schema.Struct({
  run: uuid,
  status: Schema.NullOr(Schema.String),
  failure: Schema.NullOr(Schema.String),
  attemptedAt: Schema.NullOr(Schema.Int),
  delayMs: Schema.NullOr(Schema.Int),
  revision,
  scheduledAt: Schema.NullOr(Schema.Int),
  submittedAt: Schema.Int
})
const change = { params, error: workflowErrors, payload: Schema.Struct({ revision }), success: schedule }

/**
 * Owner operations for previewing, revising and triggering durable schedules.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const schedules = HttpApiGroup.make("schedules").add(
  HttpApiEndpoint.get("list", "/system/schedules", { error: workflowErrors, success: Schema.Array(schedule) }),
  HttpApiEndpoint.get("history", "/system/schedules/:id/runs", {
    params,
    error: workflowErrors,
    success: Schema.Array(occurrence)
  }),
  HttpApiEndpoint.post("preview", "/system/schedules/preview", {
    error: workflowErrors,
    payload: Schema.Struct({ rule: scheduleRule }),
    success: Schema.Array(Schema.Int)
  }).annotate(OpenApi.Summary, "Preview up to five UTC instants in epoch milliseconds"),
  HttpApiEndpoint.post("create", "/system/schedules", {
    error: workflowErrors,
    payload: Schema.Struct(definition),
    success: schedule
  }),
  HttpApiEndpoint.post("update", "/system/schedules/:id/update", {
    params,
    error: workflowErrors,
    payload: Schema.Struct({ ...definition, revision }),
    success: schedule
  }),
  HttpApiEndpoint.post("pause", "/system/schedules/:id/pause", change),
  HttpApiEndpoint.post("resume", "/system/schedules/:id/resume", change),
  HttpApiEndpoint.post("remove", "/system/schedules/:id/delete", change),
  HttpApiEndpoint.post("trigger", "/system/schedules/:id/trigger", {
    params,
    error: workflowErrors,
    payload: Schema.Struct({ key: uuid }),
    success: Schema.Struct({ run: uuid })
  }).annotate(OpenApi.Summary, "Run now with a caller-generated UUID for safe retries")
).annotate(
  OpenApi.Description,
  "Use the system owner session. Cron rules use five fields and an IANA time zone. Each change requires the current revision."
)
