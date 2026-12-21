/**
 * Contracts for owner-approved machines and outbound worker requests.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { capability } from "@envoyos/sdk/Capability"
import { Forbidden } from "@envoyos/sdk/Errors"
import { DeviceId, RunId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error } from "./Contract.ts"
import { FreshSignIn, OwnerSession, WorkerBearer } from "./Security.ts"

const params = { id: DeviceId }

// A run transition the job policy refuses answers Forbidden. The bearer middleware adds Unauthorized.
const workerErrors = [...error, Forbidden]

const capacity = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 8 }))
const capabilities = Schema.Array(capability).check(Schema.isMaxLength(1))
const details = Schema.Struct({
  id: DeviceId,
  app: Schema.String,
  label: Schema.String,
  expires: Schema.NullOr(Schema.Int),
  revoked: Schema.Boolean,
  heartbeat: Schema.NullOr(Schema.Int),
  online: Schema.Boolean,
  advertised: Schema.Int,
  capacity: Schema.Int,
  capabilities: Schema.Array(Schema.String),
  draining: Schema.Boolean
})
const inspection = Schema.Struct({
  ...details.fields,
  attempts: Schema.Array(Schema.Struct({
    run: RunId,
    job: Schema.String,
    generation: Schema.Int,
    started: Schema.Int,
    finished: Schema.NullOr(Schema.Int),
    outcome: Schema.NullOr(Schema.String),
    active: Schema.Boolean
  }))
})

/**
 * Milliseconds an attempt stays leased after its claim or last acknowledged progress update.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export { leaseMs } from "@envoyos/sdk/Jobs"

const result = Schema.Struct({ id: DeviceId })

const lease = { run: RunId, generation: Schema.Int.check(Schema.isGreaterThan(0)) }

/**
 * Schema for a leased image or an empty queue response.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Assignment = Schema.NullOr(Schema.Struct({
  ...lease,
  job: capability,
  bytes: Schema.Int,
  url: Schema.String
}))

/**
 * Schema for the worker capacity and drain state.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Status = Schema.Struct({ id: DeviceId, capacity: Schema.Int, draining: Schema.Boolean })

/**
 * Schema for acknowledgement of a worker update.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Ack = Schema.Struct({ run: RunId })

/**
 * Owner controls for paired worker machines. Changing, draining or revoking a machine requires a fresh sign-in.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machines = HttpApiGroup.make("machines").add(
  HttpApiEndpoint.get("list", "/system/machines", {
    query: { app: Schema.optionalKey(Schema.NonEmptyString) },
    error,
    success: Schema.Array(details)
  }).annotate(OpenApi.Summary, "List paired machines, optionally for one app"),
  HttpApiEndpoint.get("inspect", "/system/machines/:id", { params, error, success: inspection }).annotate(
    OpenApi.Summary,
    "Read one machine"
  ),
  HttpApiEndpoint.post("configure", "/system/machines/:id/capabilities", {
    params,
    payload: Schema.Struct({ capabilities, capacity }),
    error,
    success: result
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Set a machine's capabilities and capacity"),
  HttpApiEndpoint.post("drain", "/system/machines/:id/drain", {
    params,
    payload: Schema.Struct({ draining: Schema.Boolean }),
    error,
    success: result
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Drain a machine or return it to service"),
  HttpApiEndpoint.post("revoke", "/system/machines/:id/revoke", {
    params,
    payload: Schema.Struct({}),
    error,
    success: result
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Revoke a machine's worker credential")
).middleware(OwnerSession).annotate(OpenApi.Description, "Send the __Host-system session cookie, and x-csrf on POST.")

/**
 * Endpoints a paired worker machine calls with its bearer token, never with browser credentials.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machineWorker = HttpApiGroup.make("machineWorker").add(
  HttpApiEndpoint.post("status", "/worker/status", {
    payload: Schema.Struct({}),
    error: workerErrors,
    success: Status
  }).annotate(OpenApi.Summary, "Read the calling machine's status"),
  HttpApiEndpoint.post("heartbeat", "/worker/heartbeat", {
    payload: Schema.Struct({ capacity }),
    error: workerErrors,
    success: Status
  }).annotate(OpenApi.Summary, "Report a heartbeat with current capacity"),
  HttpApiEndpoint.post("claim", "/worker/claim", {
    payload: Schema.Struct({}),
    error: workerErrors,
    success: Assignment
  }).annotate(OpenApi.Summary, "Claim the next job, if one is waiting"),
  HttpApiEndpoint.post("progress", "/worker/progress", {
    payload: Schema.Struct({ ...lease, percent: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 99 })) }),
    error: workerErrors,
    success: Ack
  }).annotate(OpenApi.Summary, "Report progress on a leased job"),
  HttpApiEndpoint.post("complete", "/worker/complete", {
    payload: Schema.Struct({ ...lease, sha256: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)) }),
    error: workerErrors,
    success: Ack
  }).annotate(OpenApi.Summary, "Complete a leased job with its result hash"),
  HttpApiEndpoint.post("fail", "/worker/fail", {
    payload: Schema.Struct(lease),
    error: workerErrors,
    success: Ack
  }).annotate(OpenApi.Summary, "Report that a leased job failed")
).middleware(WorkerBearer)
