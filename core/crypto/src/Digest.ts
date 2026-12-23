/**
 * Content digests for server-side storage, deduplication and integrity checks.
 * @stability unstable
 * @since 0.0.1
 */
import { Buffer } from "node:buffer"
import { createHash, timingSafeEqual } from "node:crypto"

/**
 * Lowercase hex SHA-256 for content addresses, cache keys and fingerprints that are stored or compared as text.
 *
 * @category encoding
 * @stability unstable
 * @since 0.0.1
 */
export function sha256Hex(input: string | Uint8Array) {
  return createHash("sha256").update(input).digest("hex")
}

/**
 * Unpadded URL-safe SHA-256 for stored token digests and protocol fingerprints.
 * Callers own serialization and must hash exactly the bytes they send or store.
 *
 * @category encoding
 * @stability unstable
 * @since 0.0.1
 */
export function sha256Base64Url(input: string | Uint8Array) {
  return createHash("sha256").update(input).digest("base64url")
}

/**
 * Padded standard base64 SHA-256, the encoding Content-Security-Policy hash sources require.
 *
 * @category encoding
 * @stability unstable
 * @since 0.0.1
 */
export function sha256Base64(input: string | Uint8Array) {
  return createHash("sha256").update(input).digest("base64")
}

/**
 * Compares two encoded digests in constant time. Digests of different lengths are unequal.
 *
 * @category comparisons
 * @stability unstable
 * @since 0.0.1
 */
export function digestsEqual(left: string, right: string) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}
