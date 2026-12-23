/**
 * Browser-safe subscription and signed relay payloads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const eventName = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/))

const label = Schema.String.check(Schema.isPattern(/^[^\r\n]{1,80}$/))

const events = Schema.Array(eventName).check(Schema.isMinLength(1), Schema.isMaxLength(100))

/**
 * A Standard Webhooks signing key with 32 bytes of random material.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SigningKey = Schema.String.check(Schema.isPattern(/^whsec_[A-Za-z0-9+/]{43}=$/))

/**
 * A signing key on the wire. It stays `Redacted` once decoded, so a logged or traced request never shows it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RedactedSigningKey = Schema.Redacted(SigningKey)

/**
 * Receiver registrations bind one account. Destinations subscribe to one app's named events.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WebhookRegistration = Schema.Union([
  Schema.Struct({
    direction: Schema.Literal("incoming"),
    label,
    events,
    key: RedactedSigningKey,
    connection: Uuid
  }),
  Schema.Struct({
    direction: Schema.Literal("outgoing"),
    label,
    events,
    key: RedactedSigningKey,
    app: eventName,
    destination: Schema.NonEmptyString.check(Schema.isMaxLength(2048))
  })
])

/**
 * Validate the event type and payload structure only after verifying the original bytes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RelayEvent = Schema.Struct({
  type: eventName,
  data: Schema.Record(Schema.String, Schema.Unknown).annotate({
    description: "Open by design: event fields the sender defines. The relay checks the signature before decoding."
  })
})

/**
 * Confirm a previously uncertain delivery or authorize manual recovery.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ReplayAction = Schema.Literals(["retry", "confirmed", "absent"])
