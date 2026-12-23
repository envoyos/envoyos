/**
 * Owner-managed signing keys and public delivery endpoint for signed webhook relays.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { RedactedSigningKey, RelayEvent, ReplayAction, WebhookRegistration } from "@envoyos/protocol/Webhooks"
import { FreshSignInRequired, Unauthorized } from "@envoyos/sdk/Errors"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error, Uuid } from "./Contract.ts"
import { OwnerSession, SignedRelay } from "./Security.ts"

const params = { id: Uuid }

const receipt = Schema.Struct({ id: Uuid, version: Schema.Int })

const nullable = Schema.NullOr(Schema.String)

const optionalTime = Schema.NullOr(Schema.Int)

const endpoint = Schema.Struct({
  id: Uuid,
  label: Schema.String,
  provider: nullable,
  connection: Schema.NullOr(Uuid),
  destination: nullable,
  app: nullable,
  events: Schema.Array(Schema.String),
  enabled: Schema.Boolean,
  version: Schema.Int,
  rejected: Schema.Int,
  lastFailure: nullable,
  lastRejected: optionalTime
})

const history = Schema.Struct({
  incoming: Schema.Array(Schema.Struct({ id: Uuid, kind: Schema.String, received: Schema.Int })),
  outgoing: Schema.Array(
    Schema.Struct({
      id: Uuid,
      event: Uuid,
      state: Schema.String,
      generation: Schema.Int,
      due: Schema.Int,
      created: Schema.Int
    })
  ),
  attempts: Schema.Array(
    Schema.Struct({
      delivery: Uuid,
      generation: Schema.Int,
      version: Schema.Int,
      started: Schema.Int,
      elapsed: optionalTime,
      status: optionalTime,
      outcome: Schema.String,
      reason: nullable
    })
  )
})

// Selecting an endpoint, rotating its key, disabling it and replaying a delivery need a fresh owner.
const fresh = [...error, FreshSignInRequired]

/**
 * Owner management of signing keys, delivery history and replays.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const webhooks = HttpApiGroup.make("webhooks").add(
  HttpApiEndpoint.get("list", "/system/webhooks", { error, success: Schema.Array(endpoint) }).annotate(
    OpenApi.Summary,
    "List webhook endpoints"
  ),
  HttpApiEndpoint.post("create", "/system/webhooks", { error: fresh, payload: WebhookRegistration, success: receipt })
    .annotate(OpenApi.Summary, "Register a webhook endpoint"),
  HttpApiEndpoint.post("configure", "/system/webhooks/:id/configure", {
    error: fresh,
    params,
    payload: Schema.Struct({ enabled: Schema.Boolean, version: Schema.Int }),
    success: receipt
  }).annotate(OpenApi.Summary, "Enable or disable a webhook endpoint")
    .annotate(OpenApi.Description, "Send the version the owner reviewed. A changed endpoint fails with Conflict."),
  HttpApiEndpoint.post("rotate", "/system/webhooks/:id/rotate", {
    error: fresh,
    params,
    payload: Schema.Struct({ key: RedactedSigningKey }),
    success: receipt
  }).annotate(OpenApi.Summary, "Rotate a webhook endpoint's signing key"),
  HttpApiEndpoint.get("history", "/system/webhooks/:id/deliveries", { error, params, success: history }).annotate(
    OpenApi.Summary,
    "List a webhook endpoint's deliveries"
  ),
  HttpApiEndpoint.post("replay", "/system/webhooks/deliveries/:id/replay", {
    error: fresh,
    params,
    payload: Schema.Struct({ action: ReplayAction }),
    success: Schema.Struct({ id: Uuid, state: Schema.String })
  }).annotate(OpenApi.Summary, "Retry or settle a webhook delivery")
).middleware(OwnerSession).annotate(OpenApi.Description, "Send the __Host-system session cookie, and x-csrf on POST.")

/**
 * The public delivery endpoint for signed webhook relays. It admits no browser credentials, and a signature that
 * does not verify over the original bytes fails `Unauthorized`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const webhookRelay = HttpApiGroup.make("webhookRelay").add(
  HttpApiEndpoint.post("receive", "/webhooks/:provider/:id", {
    error: [...error, Unauthorized],
    params: { id: Uuid, provider: Schema.NonEmptyString },
    payload: RelayEvent,
    success: Schema.Struct({ accepted: Schema.Boolean })
  })
    .annotate(
      OpenApi.Description,
      "Signed relay only. Send webhook-id, webhook-timestamp in Unix seconds and webhook-signature over the original bytes. Identical retries return the same response."
    ).annotate(OpenApi.Summary, "Receive a signed webhook relay delivery")
).middleware(SignedRelay)
