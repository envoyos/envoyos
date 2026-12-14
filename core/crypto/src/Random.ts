/**
 * Random credentials for Node services. Keep encoded values out of logs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { randomBytes } from "node:crypto"

/**
 * Generate an opaque URL-safe token with 256 bits of entropy.
 *
 * @category constructors
 * @stability unstable
 * @since 0.0.1
 */
export function opaqueToken() {
  return randomBytes(32).toString("base64url")
}

/**
 * Generate 32 bytes as lowercase hexadecimal for a fresh installation secret.
 *
 * @category constructors
 * @stability unstable
 * @since 0.0.1
 */
export function secretHex() {
  return randomBytes(32).toString("hex")
}

/**
 * Development Compose expects a 48-character hexadecimal password per service.
 *
 * @category constructors
 * @stability unstable
 * @since 0.0.1
 */
export function developmentPassword() {
  return randomBytes(24).toString("hex")
}
