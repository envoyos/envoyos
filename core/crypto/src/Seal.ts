/**
 * Authenticated encryption for values Core stores or hands out and later opens itself: vault records, queued owner
 * requests, refresh-token replay pairs and local file grants. One byte layout and one version for all of them, so a
 * later algorithm change can tell old ciphertexts from new ones.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

/**
 * The format version written as the first byte of every sealed value. Version 1 is AES-256-GCM with a random 96-bit
 * nonce and a 128-bit tag: `version (1) | nonce (12) | ciphertext | tag (16)`.
 *
 * @category constants
 * @stability unstable
 * @since 0.0.1
 */
export const version = 1

const nonceLength = 12
const tagLength = 16

/**
 * Encrypts `plaintext` under a 32-byte key. `associated` data is authenticated but not stored, so `open` must pass the
 * same bytes. Callers choose the text encoding of the result.
 *
 * @category encoding
 * @stability unstable
 * @since 0.0.1
 */
export function seal(key: Uint8Array, plaintext: string | Uint8Array, associated?: Uint8Array): Buffer {
  const nonce = randomBytes(nonceLength)
  const cipher = createCipheriv("aes-256-gcm", key, nonce, { authTagLength: tagLength })

  if (associated) cipher.setAAD(associated)

  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()])

  return Buffer.concat([Buffer.of(version), nonce, ciphertext, cipher.getAuthTag()])
}

/**
 * Decrypts a value from `seal`. Throws when the version is unknown, the value is too short to hold a full tag, or the
 * key, the associated data or the bytes do not match.
 *
 * @category encoding
 * @stability unstable
 * @since 0.0.1
 */
export function open(key: Uint8Array, sealed: Uint8Array, associated?: Uint8Array): Buffer {
  const bytes = Buffer.from(sealed.buffer, sealed.byteOffset, sealed.byteLength)

  if (bytes.length < 1 + nonceLength + tagLength) throw new Error("Sealed value is too short")

  if (bytes[0] !== version) throw new Error("Sealed value has an unknown version")

  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(1, 1 + nonceLength), {
    authTagLength: tagLength
  })

  if (associated) decipher.setAAD(associated)

  decipher.setAuthTag(bytes.subarray(-tagLength))

  return Buffer.concat([decipher.update(bytes.subarray(1 + nonceLength, -tagLength)), decipher.final()])
}
