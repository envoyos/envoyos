/**
 * Encrypted file inventories. The trusted recovery record identifies the header ciphertext by digest, and the header
 * lists the digest of each encrypted catalogue segment.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Clock, Effect, Schema, Stream } from "effect"
import { isDeepStrictEqual } from "node:util"

import { decrypt, encrypt } from "../archive/Encryption.ts"
import { checksum } from "../archive/Repository.ts"
import { catalogue, checkpoint, digest, inventory, InventoryError, segment, segmentFiles } from "./Checkpoint.ts"
import { exportRecords } from "./Exports.ts"
import { describeProducts, listProducts } from "./Products.ts"
import { sample } from "./Sample.ts"
import { copyToArchive, transfer } from "./Transfer.ts"

const archive = "recovery"

const headerLimit = 32 * 1024 ** 2

const segmentLimit = 16 * 1024 ** 2

const headerFormat = Schema.fromJsonString(inventory)

const segmentFormat = Schema.fromJsonString(segment)

const read = Effect.fnUntraced(function*(key: string, id: string, limit: number) {
  const provider = yield* StorageProvider
  const { size } = yield* provider.head(archive, key)

  if (size <= 0 || size > limit) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  const body = yield* provider.read(archive, key, { start: 0, end: size - 1 })
  const bytes = Buffer.concat(yield* Stream.runCollect(body))

  if (bytes.length !== size || checksum(bytes) !== id) {
    return yield* new InventoryError({ reason: "Integrity", ids: [] })
  }

  return new TextDecoder().decode(yield* decrypt(bytes))
})

const load = Effect.fnUntraced(function*(id: string) {
  if (!Schema.is(digest)(id)) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  const provider = yield* StorageProvider

  if (!provider.isolatedBucket(archive)) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  const plaintext = yield* read("inventories/" + id, id, headerLimit)

  return yield* Schema.decodeUnknownEffect(headerFormat)(plaintext).pipe(
    Effect.mapError(() => new InventoryError({ reason: "Invalid", ids: [] }))
  )
})

const loadSegment = Effect.fnUntraced(function*(entry: typeof inventory.Type["segments"][number]) {
  const plaintext = yield* read("inventory-segments/" + entry.digest, entry.digest, segmentLimit)
  const decoded = yield* Schema.decodeUnknownEffect(segmentFormat)(plaintext).pipe(
    Effect.mapError(() => new InventoryError({ reason: "Invalid", ids: [] }))
  )

  if (decoded.files.length !== entry.count) return yield* new InventoryError({ reason: "Invalid", ids: [] })

  return decoded.files
})

// Content-addressed and write-once. An identical segment from an earlier capture is already in place.
const publish = Effect.fnUntraced(function*(key: string, id: string, ciphertext: Uint8Array) {
  const provider = yield* StorageProvider

  yield* provider.put(archive, key, ciphertext).pipe(
    Effect.catch((error) => error.reason === "Exists" ? Effect.void : Effect.fail(error))
  )

  const stored = yield* provider.verify(archive, key)

  if (stored.sha256 !== id || stored.size !== ciphertext.length) {
    return yield* new InventoryError({ reason: "Integrity", ids: [] })
  }
})

/**
 * Copy blobs the ledger does not record, spot check the archive, then publish the encrypted segments and the header
 * that lists them. A segment over 16 MiB fails with `TooLarge`.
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
    const started = yield* Clock.currentTimeMillis
    const snapshot = { ...boundary, products: yield* describeProducts(before) }
    const stats = yield* copyToArchive(snapshot, archive)

    yield* sample(snapshot, archive, started)

    if (!isDeepStrictEqual(before, yield* listProducts())) {
      return yield* new InventoryError({ reason: "Conflict", ids: [] })
    }

    const segments: Array<typeof inventory.Type["segments"][number]> = []

    for (let start = 0; start < snapshot.files.length; start += segmentFiles) {
      const files = snapshot.files.slice(start, start + segmentFiles)
      const json = yield* Schema.encodeEffect(segmentFormat)({ format: 2, files }).pipe(
        Effect.mapError(() => new InventoryError({ reason: "Invalid", ids: [] }))
      )
      const encrypted = yield* encrypt(new TextEncoder().encode(json))

      if (encrypted.length > segmentLimit) return yield* new InventoryError({ reason: "TooLarge", ids: [] })

      const id = checksum(encrypted)

      yield* publish("inventory-segments/" + id, id, encrypted)
      segments.push({ digest: id, count: files.length, bytes: encrypted.length })
    }

    const { targetTime, lsn, products, records } = snapshot
    const json = yield* Schema.encodeEffect(headerFormat)({ format: 2, targetTime, lsn, segments, products, records })
      .pipe(Effect.mapError(() => new InventoryError({ reason: "Invalid", ids: [] })))
    const encrypted = yield* encrypt(new TextEncoder().encode(json))

    if (encrypted.length > headerLimit) return yield* new InventoryError({ reason: "TooLarge", ids: [] })

    const id = checksum(encrypted)

    yield* publish("inventories/" + id, id, encrypted)

    return { targetTime, lsn, digest: id, ...stats }
  }))
})

/**
 * Verify the encrypted inventory and read every archived blob without consulting the original bucket. This is the
 * full drill the owner runs on purpose.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const verify = Effect.fn("Recovery.verify")(function*(id: string) {
  const header = yield* load(id)
  const seen = new Set<string>()
  let count = 0
  let bytes = 0

  for (const entry of header.segments) {
    const stats = yield* transfer({ files: yield* loadSegment(entry) }, archive, "verify", seen)

    count += stats.count
    bytes += stats.bytes
  }

  const products = yield* transfer({ files: [], products: header.products }, archive, "verify")

  return {
    targetTime: header.targetTime,
    lsn: header.lsn,
    digest: id,
    count: count + products.count,
    bytes: bytes + products.bytes
  }
})

/**
 * Accept only the matching restored catalogue, compared one segment at a time. Populate missing keys in the isolated
 * replacement buckets, reading each archived object once.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const restore = Effect.fn("Recovery.restore")(function*(id: string) {
  const db = yield* Database
  const header = yield* load(id)
  const { applications } = yield* db.transaction(exportRecords)

  if (!isDeepStrictEqual(header.records.applications, applications)) {
    return yield* new InventoryError({ reason: "Mismatch", ids: [] })
  }

  const seen = new Set<string>()
  let after: string | undefined
  let count = 0
  let bytes = 0

  for (const entry of header.segments) {
    const files = yield* loadSegment(entry)
    const restored = yield* db.transaction((tx) => catalogue(tx, { after, limit: entry.count }))

    if (!isDeepStrictEqual(files, restored)) return yield* new InventoryError({ reason: "Mismatch", ids: [] })

    const stats = yield* transfer({ files }, archive, "restore", seen)

    after = files.at(-1)?.id ?? after
    count += stats.count
    bytes += stats.bytes
  }

  const extra = yield* db.transaction((tx) => catalogue(tx, { after, limit: 1 }))

  if (extra.length) return yield* new InventoryError({ reason: "Mismatch", ids: [] })

  const products = yield* transfer({ files: [], products: header.products }, archive, "restore")

  return {
    targetTime: header.targetTime,
    lsn: header.lsn,
    digest: id,
    count: count + products.count,
    bytes: bytes + products.bytes
  }
})
