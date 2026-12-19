/**
 * Standard Webhooks v1 timestamp and message verification on unmodified bytes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { signingKey } from "@envoyos/protocol/Webhooks"
import { Effect, Redacted, Schema } from "effect"
import { createHmac, timingSafeEqual } from "node:crypto"

import { WebhookError } from "./Endpoints.ts"

/**
 * The delivery ID and Unix timestamp are authenticated alongside the body.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Message = { readonly id: string; readonly timestamp: string; readonly body: Uint8Array }

/**
 * Decodes a stored `whsec_` key into its HMAC bytes. Any other format fails `Invalid`.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const signingSecret = (key: Redacted.Redacted<string>) =>
  Schema.decodeUnknownEffect(signingKey)(Redacted.value(key)).pipe(
    Effect.map((value) => Buffer.from(value.slice("whsec_".length), "base64")),
    Effect.mapError(() => new WebhookError({ reason: "Invalid" }))
  )

const mac = ({ id, timestamp, body }: Message, secret: Uint8Array) =>
  createHmac("sha256", secret).update(id + "." + timestamp + ".").update(body).digest()

/**
 * Generates the wire value of the webhook-signature header.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const sign = (message: Message, secret: Uint8Array) => "v1," + mac(message, secret).toString("base64")

/**
 * Accepts a matching v1 signature within five minutes of server time.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function verifies(message: Message, secret: Uint8Array, signature: string, now: number) {
  if (
    !/^[A-Za-z0-9_-]{1,160}$/.test(message.id) || !/^\d{10}$/.test(message.timestamp) ||
    Math.abs(now - Number(message.timestamp) * 1000) > 300000
  ) return false

  const expected = mac(message, secret)

  return signature.split(" ").some((value) =>
    /^v1,[A-Za-z0-9+/]{43}=$/.test(value) && timingSafeEqual(expected, Buffer.from(value.slice(3), "base64"))
  )
}
