/**
 * Contracts for owner-approved machines and outbound worker requests.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { unauthorized, unavailable, uuid } from "./Contract.ts"

const params = { id: uuid }
const error = [
  unauthorized,
  unavailable
]

const capacity = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 8 }))
const capability = Schema.Literal("image.checksum")
const capabilities = Schema.Array(capability).check(Schema.isMaxLength(1))
const details = Schema.Struct({
  id: uuid,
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
    run: uuid,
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

const result = Schema.Struct({ id: uuid })

const lease = { run: uuid, generation: Schema.Int.check(Schema.isGreaterThan(0)) }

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
export const Status = Schema.Struct({ id: uuid, capacity: Schema.Int, draining: Schema.Boolean })

/**
 * Schema for acknowledgement of a worker update.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Ack = Schema.Struct({ run: uuid })

/**
 * Owner controls and worker endpoints with separate credential requirements.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machines = HttpApiGroup.make("machines").add(
  HttpApiEndpoint.get("list", "/system/machines", { error, success: Schema.Array(details) }),
  HttpApiEndpoint.get("inspect", "/system/machines/:id", { params, error, success: inspection }),
  HttpApiEndpoint.post("configure", "/system/machines/:id/capabilities", {
    params,
    payload: Schema.Struct({ capabilities, capacity }),
    error,
    success: result
  }),
  HttpApiEndpoint.post("drain", "/system/machines/:id/drain", {
    params,
    payload: Schema.Struct({ draining: Schema.Boolean }),
    error,
    success: result
  }),
  HttpApiEndpoint.post("revoke", "/system/machines/:id/revoke", {
    params,
    payload: Schema.Struct({}),
    error,
    success: result
  }),
  HttpApiEndpoint.post("status", "/worker/status", { payload: Schema.Struct({}), error, success: Status }),
  HttpApiEndpoint.post("heartbeat", "/worker/heartbeat", {
    payload: Schema.Struct({ capacity }),
    error,
    success: Status
  }),
  HttpApiEndpoint.post("claim", "/worker/claim", {
    payload: Schema.Struct({}),
    error,
    success: Assignment
  }),
  HttpApiEndpoint.post("progress", "/worker/progress", {
    payload: Schema.Struct({ ...lease, percent: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 99 })) }),
    error,
    success: Ack
  }),
  HttpApiEndpoint.post("complete", "/worker/complete", {
    payload: Schema.Struct({ ...lease, sha256: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)) }),
    error,
    success: Ack
  }),
  HttpApiEndpoint.post("fail", "/worker/fail", {
    payload: Schema.Struct(lease),
    error,
    success: Ack
  })
).annotate(
  OpenApi.Description,
  "Use an owner session for machine management. Worker endpoints require a paired worker bearer token without browser credentials."
)
