/**
 * Encrypted file inventories. The trusted recovery record identifies the exact ciphertext by digest.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, Schema, Stream } from "effect"
import { isDeepStrictEqual } from "node:util"

import { decrypt, encrypt } from "../archive/Encryption.ts"
import { checksum } from "../archive/Repository.ts"
import { catalogue, checkpoint, digest, inventory, InventoryError } from "./Checkpoint.ts"
import { exportRecords } from "./Exports.ts"
import { describeProducts, listProducts } from "./Products.ts"
import { transfer } from "./Transfer.ts"

const archive = "recovery"

const maximum = 32 * 1024 ** 2
const format = Schema.fromJsonString(inventory)

const load = Effect.fnUntraced(function*(id: string) {
  if (!Schema.is(digest)(id)) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  const provider = yield* StorageProvider

  if (!provider.isolatedBucket(archive)) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  const key = "inventories/" + id
  const { size } = yield* provider.head(archive, key)

  if (size <= 0 || size > maximum) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  const body = yield* provider.read(archive, key, { start: 0, end: size - 1 })
  const bytes = Buffer.concat(yield* Stream.runCollect(body))

  if (bytes.length !== size || checksum(bytes) !== id) {
    return yield* new InventoryError({ reason: "Integrity", ids: [] })
  }

  const plaintext = yield* decrypt(bytes)

  return yield* Schema.decodeUnknownEffect(format)(new TextDecoder().decode(plaintext)).pipe(
    Effect.mapError(() => new InventoryError({ reason: "Invalid", ids: [] }))
  )
})

/**
 * Copy missing blobs and verify the complete set before publishing the encrypted inventory.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const capture = Effect.fn("Recovery.capture")(function*() {
  const provider = yield* StorageProvider

  if (!provider.isolatedBucket(archive)) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  const before = yield* listProducts()

  return yield* checkpoint(Effect.fnUntraced(function*(boundary) {
    const snapshot = { ...boundary, products: yield* describeProducts(before) }
    const json = yield* Schema.encodeEffect(format)(snapshot).pipe(
      Effect.mapError(() => new InventoryError({ reason: "Invalid", ids: [] }))
    )
    const encrypted = yield* encrypt(new TextEncoder().encode(json))

    if (encrypted.length > maximum) return yield* new InventoryError({ reason: "Invalid", ids: [] })

    const id = checksum(encrypted)
    const key = "inventories/" + id
    const stats = yield* transfer(snapshot, archive, "copy")

    if (!isDeepStrictEqual(before, yield* listProducts())) {
      return yield* new InventoryError({ reason: "Conflict", ids: [] })
    }

    yield* provider.put(archive, key, encrypted)

    const stored = yield* provider.verify(archive, key)

    if (stored.sha256 !== id || stored.size !== encrypted.length) {
      return yield* new InventoryError({ reason: "Integrity", ids: [] })
    }

    return { targetTime: snapshot.targetTime, lsn: snapshot.lsn, digest: id, ...stats }
  }))
})

/**
 * Verify the encrypted inventory and every archived blob without consulting the original bucket.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const verify = Effect.fn("Recovery.verify")(function*(id: string) {
  const snapshot = yield* load(id)
  const stats = yield* transfer(snapshot, archive, "verify")

  return { targetTime: snapshot.targetTime, lsn: snapshot.lsn, digest: id, ...stats }
})

/**
 * Accept only the matching restored catalogue. Populate missing keys in the isolated replacement buckets.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const restore = Effect.fn("Recovery.restore")(function*(id: string) {
  const db = yield* Database
  const snapshot = yield* load(id)
  const { files, applications } = yield* db.transaction((tx) => Effect.gen(function*() {
    const files = yield* catalogue(tx)
    return { files, applications: (yield* exportRecords(tx)).applications }
  }))

  if (!isDeepStrictEqual(snapshot.files, files) || !isDeepStrictEqual(snapshot.records.applications, applications)) {
    return yield* new InventoryError({ reason: "Mismatch", ids: [] })
  }

  yield* transfer(snapshot, archive, "verify")

  const stats = yield* transfer(snapshot, archive, "restore")

  return { targetTime: snapshot.targetTime, lsn: snapshot.lsn, digest: id, ...stats }
})
