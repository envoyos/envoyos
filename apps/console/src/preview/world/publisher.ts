/**
 * Verify the same signed release bytes locally without contacting the publisher.
 * @stability unstable
 * @since 0.0.1
 */
import type { SignedTools } from "@envoyos/protocol/Integrations"
import { Effect } from "effect"

const encoder = new TextEncoder()

function decode(value: string) {
  const original = value.replaceAll("-", "+").replaceAll("_", "/")
  const decoded = atob(original)

  if (btoa(decoded).replace(/=+$/, "") !== original) throw new Error("Invalid encoding")

  return Uint8Array.from(decoded, (letter) => letter.charCodeAt(0))
}

/**
 * The lowercase hex SHA-256 of a string or bytes.
 * @internal
 */
export const fingerprint = (value: string | Uint8Array<ArrayBuffer>) =>
  Effect.tryPromise(() => crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value))
    .pipe(Effect.map((hash) => Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")))

/**
 * Check a signed release with Web Crypto and return the publisher and descriptor fingerprints. Fails with a short reason.
 * @internal
 */
export const verifyPublisher = Effect.fnUntraced(function*(signed: typeof SignedTools.Type) {
  if (encoder.encode(signed.descriptor).length > 65536) return yield* Effect.fail("Invalid length")

  const bytes = yield* Effect.try(() => decode(signed.publicKey))
  const signature = yield* Effect.try(() => decode(signed.signature))
  const key = yield* Effect.tryPromise(() => crypto.subtle.importKey("spki", bytes, "Ed25519", false, ["verify"]))
  const valid = yield* Effect.tryPromise(() =>
    crypto.subtle.verify("Ed25519", key, signature, encoder.encode("envoyos.app.v1\0" + signed.descriptor))
  )

  if (!valid) return yield* Effect.fail("Invalid signature")

  return { publisher: yield* fingerprint(bytes), digest: yield* fingerprint(signed.descriptor) }
})
