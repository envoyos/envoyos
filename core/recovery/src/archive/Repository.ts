/**
 * Read independent recovery evidence without a running database or application.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { syncDirectory, writeSynced } from "@envoyos/storage/provider/DurableFiles"
import { fileError } from "@envoyos/storage/provider/Errors"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Config, Effect, FileSystem, Option, Schema, Stream } from "effect"
import { createPrivateKey, createPublicKey, sign, verify } from "node:crypto"
import { isAbsolute, join } from "node:path"

import { identifier, RecoveryError, verified } from "../RecoveryPoint.ts"

const directory = Effect.gen(function*() {
  const root = yield* Config.option(Config.NonEmptyString("RECOVERY_REPOSITORY"))
  if (Option.isSome(root)) return isAbsolute(root.value) ? root.value : yield* new RecoveryError({ reason: "Archive" })
  const provider = yield* Config.option(Config.String("BACKUP_PROVIDER"))
  if (Option.getOrUndefined(provider) === "filesystem") return yield* Config.NonEmptyString("BACKUP_DIRECTORY")
})

const bucket = Effect.gen(function*() {
  const provider = yield* StorageProvider
  if (!provider.isolatedBucket("recovery")) return yield* new RecoveryError({ reason: "Archive" })
  return provider
})

type File = "pending" | "json" | "age"
const path = (type: File, id: string) => "checkpoints/" + type + "/" + id
const maximum = 32 * 1024 ** 2

/**
 * Bound untrusted archive reads before signature and ciphertext verification.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const load = Effect.fnUntraced(function*(id: string, type: File) {
  if (!Schema.is(identifier)(id)) return yield* new RecoveryError({ reason: "Archive" })
  const root = yield* directory
  if (root) {
    const fs = yield* FileSystem.FileSystem
    const name = join(root, id + "." + type)
    const info = yield* fs.lstat(name)
    if (info.type !== "File" || info.size <= 0 || info.size > maximum) {
      return yield* new RecoveryError({ reason: "Archive" })
    }
    return Buffer.from(yield* fs.readFile(name))
  }

  const provider = yield* bucket
  const key = path(type, id)
  const { size } = yield* provider.head("recovery", key)
  if (size <= 0 || size > maximum) return yield* new RecoveryError({ reason: "Archive" })
  const source = yield* provider.read("recovery", key, { start: 0, end: size - 1 })
  const bytes = Buffer.concat(yield* Stream.runCollect(source))
  if (bytes.length !== size) return yield* new RecoveryError({ reason: "Archive" })
  return bytes
})

/**
 * Hash ciphertext and signed records without exposing their contents.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export { sha256Hex as checksum }

/**
 * Use an independent Ed25519 signing key. Verification keys travel out of band.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const seal = Effect.fnUntraced(function*(record: unknown) {
  const fs = yield* FileSystem.FileSystem
  const key = yield* fs.readFileString(yield* Config.String("RECOVERY_SIGNING_FILE"))
  const body = JSON.stringify(record)

  return yield* Effect.try({
    try: () => {
      const privateKey = createPrivateKey(key)

      if (privateKey.asymmetricKeyType !== "ed25519") throw new RecoveryError({ reason: "Signature" })

      return JSON.stringify({ body, signature: sign(null, Buffer.from(body), privateKey).toString("base64") })
    },
    catch: () => new RecoveryError({ reason: "Signature" })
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
  const key = yield* fs.readFileString(yield* Config.String("RECOVERY_PUBLIC_FILE"))
  const signed = yield* Schema.decodeUnknownEffect(envelope)(text).pipe(
    Effect.mapError(() => new RecoveryError({ reason: "Signature" }))
  )

  const valid = yield* Effect.try({
    try: () => {
      const publicKey = createPublicKey(key)

      return publicKey.asymmetricKeyType === "ed25519" &&
        verify(null, Buffer.from(signed.body), publicKey, Buffer.from(signed.signature, "base64"))
    },
    catch: () => new RecoveryError({ reason: "Signature" })
  })

  if (!valid) return yield* new RecoveryError({ reason: "Signature" })

  return signed.body
})

/**
 * Publish once with a conditional PUT or an exclusive link. A second publication fails `ProviderError` `Exists`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publish = Effect.fnUntraced(function*(id: string, type: File, content: string | Uint8Array) {
  const bytes = Buffer.from(content)
  if (!Schema.is(identifier)(id) || !bytes.length || bytes.length > maximum) {
    return yield* new RecoveryError({ reason: "Archive" })
  }
  const root = yield* directory
  if (!root) return yield* (yield* bucket).put("recovery", path(type, id), bytes)
  const fs = yield* FileSystem.FileSystem

  yield* Effect.scoped(Effect.gen(function*() {
    const temporary = yield* fs.makeTempFileScoped({ directory: root })

    yield* writeSynced(fs, temporary, Stream.succeed(bytes))
    yield* fs.link(temporary, join(root, id + "." + type))
    yield* syncDirectory(fs, root)
  })).pipe(Effect.mapError(fileError))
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

  const body = yield* authenticate((yield* load(id, "json")).toString("utf8"))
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
  const root = yield* directory
  if (root) {
    const fs = yield* FileSystem.FileSystem
    const names = yield* fs.readDirectory(root)
    return names.filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5)).filter(Schema.is(identifier))
      .sort()
  }

  const provider = yield* bucket
  const prefix = path("json", "")
  const ids: Array<string> = []
  let cursor: string | undefined
  do {
    const page = yield* provider.list("recovery", prefix, cursor)
    for (const item of page.items) {
      const id = item.key.slice(prefix.length)
      if (Schema.is(identifier)(id)) ids.push(id)
    }
    cursor = page.next
  } while (cursor)
  return ids.sort()
})
