/**
 * Authenticate a single queued owner request without storing cleartext settings in the inbox.
 * @stability unstable
 * @since 0.0.1
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

/** @internal */
export function seal(key: string, message: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv)
  const ciphertext = Buffer.concat([cipher.update(message), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url")
}

/** @internal */
export function unseal(key: string, envelope: string) {
  const bytes = Buffer.from(envelope, "base64url")
  const cipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), bytes.subarray(0, 12))
  cipher.setAuthTag(bytes.subarray(12, 28))
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString()
}
