/**
 * Authenticate a single queued owner request without storing cleartext settings in the inbox.
 * @stability unstable
 * @since 0.0.1
 */
import { open, seal as sealBytes } from "@envoyos/crypto/Seal"

/**
 * Encrypts a message under a hex key with `@envoyos/crypto/Seal` and returns it as base64url.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function seal(key: string, message: string) {
  return sealBytes(Buffer.from(key, "hex"), message).toString("base64url")
}

/**
 * Decrypts an envelope from `seal` with the same hex key. Throws when the key or the tag does not match.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function unseal(key: string, envelope: string) {
  return open(Buffer.from(key, "hex"), Buffer.from(envelope, "base64url")).toString()
}
