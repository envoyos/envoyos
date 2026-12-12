/**
 * Read independent recovery evidence without a running database or application.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, FileSystem, Schema } from "effect"
import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto"
import { join } from "node:path"

import { identifier, RecoveryError, verified } from "../RecoveryPoint.ts"

/**
 * Resolve the operator's independent repository mount.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const directory = Config.String("ENVOYOS_RECOVERY_REPOSITORY")

/**
 * Hash ciphertext and signed records without exposing their contents.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const checksum = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex")

const signature = new RecoveryError({ reason: "Signature" })

/**
 * Use an independent Ed25519 signing key. Verification keys travel out of band.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const seal = Effect.fnUntraced(function*(record: unknown) {
  const fs = yield* FileSystem.FileSystem
  const key = yield* fs.readFileString(yield* Config.String("ENVOYOS_RECOVERY_SIGNING_FILE"))
  const body = JSON.stringify(record)

  return yield* Effect.try({
    try: () => {
      const privateKey = createPrivateKey(key)

      if (privateKey.asymmetricKeyType !== "ed25519") throw signature

      return JSON.stringify({ body, signature: sign(null, Buffer.from(body), privateKey).toString("base64") })
    },
    catch: () => signature
  })
})

const envelope = Schema.fromJsonString(Schema.Struct({ body: Schema.String, signature: Schema.String }))

/**
 * Verify before interpreting fields or opening any paths selected by a record.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authenticate = Effect.fnUntraced(function*(text: string) {
  const fs = yield* FileSystem.FileSystem
  const key = yield* fs.readFileString(yield* Config.String("ENVOYOS_RECOVERY_PUBLIC_FILE"))
  const signed = yield* Schema.decodeUnknownEffect(envelope)(text).pipe(Effect.mapError(() => signature))

  const valid = yield* Effect.try({
    try: () => {
      const publicKey = createPublicKey(key)

      return publicKey.asymmetricKeyType === "ed25519" &&
        verify(null, Buffer.from(signed.body), publicKey, Buffer.from(signed.signature, "base64"))
    },
    catch: () => signature
  })

  if (!valid) return yield* signature

  return signed.body
})

/**
 * Publish by an exclusive link after a complete write. Existing points are immutable.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publish = Effect.fnUntraced(function*(name: string, content: string | Uint8Array) {
  const fs = yield* FileSystem.FileSystem
  const root = yield* directory

  yield* Effect.scoped(Effect.gen(function*() {
    const temporary = yield* fs.makeTempFileScoped({ directory: root })

    if (typeof content === "string") yield* fs.writeFileString(temporary, content)
    else yield* fs.writeFile(temporary, content)

    yield* fs.link(temporary, join(root, name))
  }))
})

/**
 * Load the signed recovery point even when the entire source host is offline.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const read = Effect.fn("Recovery.read")(function*(id: string) {
  if (!Schema.is(identifier)(id)) return yield* new RecoveryError({ reason: "Invalid" })

  const fs = yield* FileSystem.FileSystem
  const path = join(yield* directory, id + ".json")
  const body = yield* authenticate(yield* fs.readFileString(path))
  const point = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(verified))(body)

  if (point.id !== id) return yield* new RecoveryError({ reason: "Conflict" })

  return point
})

/**
 * Discover signed manifest names without consulting the application database.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const names = yield* fs.readDirectory(yield* directory)

  return names.filter((name) => name.endsWith(".json") && Schema.is(identifier)(name.slice(0, -5)))
    .map((name) => name.slice(0, -5)).sort()
})
