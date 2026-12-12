/**
 * Standard Webhooks v1 timestamp and message verification on unmodified bytes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Redacted } from "effect"
import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * The delivery ID and Unix timestamp are authenticated alongside the body.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Message = { readonly id: string; readonly timestamp: string; readonly body: Uint8Array }

const mac = ({ id, timestamp, body }: Message, key: Redacted.Redacted<string>) =>
  createHmac("sha256", Buffer.from(Redacted.value(key).slice(6), "base64"))
    .update(id + "." + timestamp + ".").update(body).digest()

/**
 * Generates the wire value of the webhook-signature header.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const sign = (message: Message, key: Redacted.Redacted<string>) => "v1," + mac(message, key).toString("base64")

/**
 * Accepts a matching v1 signature within five minutes of server time.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function verifies(message: Message, key: Redacted.Redacted<string>, signature: string, now: number) {
  if (
    !/^[A-Za-z0-9_-]{1,160}$/.test(message.id) || !/^\d{10}$/.test(message.timestamp) ||
    Math.abs(now - Number(message.timestamp) * 1000) > 300000
  ) return false

  const expected = mac(message, key)

  return signature.split(" ").some((value) =>
    /^v1,[A-Za-z0-9+/]{43}=$/.test(value) && timingSafeEqual(expected, Buffer.from(value.slice(3), "base64"))
  )
}
