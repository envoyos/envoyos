/**
 * Authenticate a single queued owner request without storing cleartext settings in the inbox.
 * @stability unstable
 * @since 0.0.1
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

/**
 * Encrypts a message with AES-256-GCM under a hex key and returns `iv`, tag and ciphertext as base64url.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function seal(key: string, message: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv)
  const ciphertext = Buffer.concat([cipher.update(message), cipher.final()])

  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url")
}

/**
 * Decrypts an envelope from `seal` with the same hex key. Throws when the key or the tag does not match.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function unseal(key: string, envelope: string) {
  const bytes = Buffer.from(envelope, "base64url")
  const cipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), bytes.subarray(0, 12))
  cipher.setAuthTag(bytes.subarray(12, 28))

  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString()
}
