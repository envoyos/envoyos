/**
 * Version one authenticates the entire tar and its header. Only the derived encryption
 * key crosses the host queue. Confirmation proves possession of the decrypted payload.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Redacted, Schema } from "effect"

const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))

/**
 * An owner request to the host for an encrypted recovery kit.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const KitRequest = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("kit"),
    salt: Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/)),
    key: digest
  }),
  Schema.Struct({ action: Schema.Literal("confirmKit"), proof: digest })
])

/**
 * Largest recovery kit accepted, in bytes.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const kitLimit = 64 * 1024 * 1024

/**
 * Maximum age of a single-use download, measured in milliseconds from the owner request.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const downloadWindow = 10 * 60 * 1000

/**
 * The bytes every recovery kit file starts with.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const kitMagic = new TextEncoder().encode("EnvoyOS1")

/**
 * A recovery kit operation failed. `Invalid` means the file is too large, malformed, tampered with or the passphrase
 * is wrong; the two cannot be told apart. `Crypto` means the browser's Web Crypto API refused a key operation.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class RecoveryKitError extends Schema.TaggedError<RecoveryKitError>(
  "@envoyos/protocol/RecoveryKit/RecoveryKitError"
)("RecoveryKitError", { reason: Schema.Literals(["Invalid", "Crypto"]) }) {}

const saltEnd = kitMagic.length + 16
const header = saltEnd + 12

function kitHex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
}

const deriveKey = Effect.fnUntraced(function*(passphrase: Redacted.Redacted<string>, salt: Uint8Array<ArrayBuffer>) {
  const password = new TextEncoder().encode(Redacted.value(passphrase))
  const base = yield* Effect.tryPromise({
    try: () => crypto.subtle.importKey("raw", password, "PBKDF2", false, ["deriveBits"]),
    catch: () => new RecoveryKitError({ reason: "Crypto" })
  }).pipe(Effect.ensuring(Effect.sync(() => password.fill(0))))

  return new Uint8Array(
    yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.deriveBits(
          { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
          base,
          256
        ),
      catch: () => new RecoveryKitError({ reason: "Crypto" })
    })
  )
})

/**
 * Derive an independent key with a fresh salt for one encrypted download.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const prepareKit = Effect.fnUntraced(function*(passphrase: Redacted.Redacted<string>) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const derived = yield* deriveKey(passphrase, salt)
  const key = kitHex(derived)
  derived.fill(0)

  return { action: "kit", salt: kitHex(salt), key } as const
})

/**
 * Decrypt a recovery kit with the owner passphrase. Fails with `RecoveryKitError` `Invalid` when the file is too large,
 * malformed or the passphrase is wrong.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export const decryptKit = Effect.fnUntraced(function*(file: Uint8Array, passphrase: Redacted.Redacted<string>) {
  if (file.length > kitLimit || file.length <= header + 16 || !kitMagic.every((b, i) => file[i] === b)) {
    return yield* new RecoveryKitError({ reason: "Invalid" })
  }

  const bytes = file.buffer instanceof ArrayBuffer ?
    new Uint8Array(file.buffer, file.byteOffset, file.length) :
    new Uint8Array(file)
  const salt = bytes.subarray(kitMagic.length, saltEnd)
  const derived = yield* deriveKey(passphrase, salt)
  const key = yield* Effect.tryPromise({
    try: () => crypto.subtle.importKey("raw", derived, "AES-GCM", false, ["decrypt"]),
    catch: () => new RecoveryKitError({ reason: "Crypto" })
  }).pipe(Effect.ensuring(Effect.sync(() => derived.fill(0))))

  return new Uint8Array(
    yield* Effect.tryPromise({
      try: () =>
        crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: bytes.subarray(saltEnd, header),
            additionalData: bytes.subarray(0, header)
          },
          key,
          bytes.subarray(header)
        ),
      // AES-GCM rejects a wrong key and tampered bytes alike.
      catch: () => new RecoveryKitError({ reason: "Invalid" })
    })
  )
})

/**
 * Authenticate a saved kit and return proof for that download without uploading its contents.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const confirmKit = Effect.fnUntraced(function*(file: Uint8Array, passphrase: Redacted.Redacted<string>) {
  const payload = yield* decryptKit(file, passphrase)
  const digest = yield* Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", payload),
    catch: () => new RecoveryKitError({ reason: "Crypto" })
  }).pipe(Effect.ensuring(Effect.sync(() => payload.fill(0))))

  // Distinguish re-exports of identical installation files under a fresh passphrase.
  const binding = new Uint8Array(header + digest.byteLength)
  binding.set(file.subarray(0, header))
  binding.set(new Uint8Array(digest), header)
  const proof = yield* Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", binding),
    catch: () => new RecoveryKitError({ reason: "Crypto" })
  })

  return { action: "confirmKit", proof: kitHex(new Uint8Array(proof)) } as const
})
