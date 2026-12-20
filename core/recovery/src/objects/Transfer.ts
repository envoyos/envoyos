/**
 * Content-addressed transfers between the application and a separately authorized repository.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect } from "effect"

import { type file, InventoryError, type snapshot } from "./Checkpoint.ts"
import { blobKey, productKey, record, recorded } from "./Ledger.ts"
import { transferProduct } from "./Products.ts"

type File = typeof file.Type

type Mode = "copy" | "verify" | "restore"

const transferBlob = Effect.fnUntraced(
  function*(file: File, archive: string, mode: Mode) {
    const provider = yield* StorageProvider
    const stored = { location: archive, key: blobKey(file) }
    const source = mode === "copy" ? file : stored
    const destination = mode === "restore" ? file : stored

    if (file.location === archive) return yield* new InventoryError({ reason: "Conflict", ids: [file.id] })

    const existing = yield* provider.head(destination.location, destination.key).pipe(
      Effect.catch((error) => error.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(error))
    )

    if (!existing && mode === "verify") return yield* new ProviderError({ reason: "Missing" })

    // An existing destination is read once and must match, so conflicting replacement bytes stop a restore.
    const result = existing
      ? yield* provider.verify(destination.location, destination.key)
      : yield* provider.copy(source.location, source.key, destination.location, destination.key, file.bytes)

    if (!result) return yield* new InventoryError({ reason: "Conflict", ids: [file.id] })

    if (result.size !== file.bytes || result.sha256 !== file.sha256) {
      return yield* new InventoryError({ reason: "Integrity", ids: [file.id] })
    }
  },
  Effect.retry({
    times: 2,
    // `Exists` means a concurrent copy won the write-once key. The retry finds it and verifies it.
    while: (error) =>
      error._tag === "ProviderError" &&
      (error.reason === "Missing" || error.reason === "Unavailable" || error.reason === "Exists")
  })
)

type Contents = Pick<typeof snapshot.Type, "files" | "products">

type Ledger<E, R> = {
  readonly skipped: ReadonlySet<string>
  readonly record: (key: string, sha256: string, bytes: number) => Effect.Effect<void, E, R>
}

const run = Effect.fnUntraced(
  function*<E, R>(contents: Contents, archive: string, mode: Mode, seen: Set<string>, ledger: Ledger<E, R>) {
    const live = contents.files.filter((file) => file.deletedAt === null)
    const unique = new Map<string, File>()

    for (const file of live) {
      if (!seen.has(file.blobId)) unique.set(file.blobId, file)
      seen.add(file.blobId)
    }

    const products = contents.products ?? []
    const missing = new Set<string>()
    let bytes = 0

    yield* Effect.forEach(unique.values(), (file) => {
      const key = blobKey(file)

      bytes += file.bytes

      if (ledger.skipped.has(key)) return Effect.void

      return transferBlob(file, archive, mode).pipe(
        Effect.as(true),
        Effect.catchTag(
          "ProviderError",
          (error) => error.reason === "Missing" ? Effect.succeed(false) : Effect.fail(error)
        ),
        Effect.flatMap((found) => {
          if (found) return ledger.record(key, file.sha256, file.bytes)

          missing.add(file.blobId)
          return Effect.void
        })
      )
    }, { concurrency: 4, discard: true })

    if (missing.size) {
      const ids = live.filter((file) => missing.has(file.blobId)).map((file) => file.id)

      return yield* new InventoryError({ reason: "Missing", ids })
    }

    for (const product of products) {
      const key = productKey(product)

      bytes += product.bytes

      if (ledger.skipped.has(key)) continue

      yield* transferProduct(product, archive, mode)
      yield* ledger.record(key, product.sha256, product.bytes)
    }

    return { count: live.length + products.length, bytes }
  }
)

/**
 * Copy every live blob and product into the archive, reading each physical blob once. Objects the ledger records
 * with the same digest and size are skipped without a request. Each new copy is checked against the digest of the
 * bytes it streamed, then recorded. A missing shared blob invalidates every version using it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const copyToArchive = Effect.fn("Recovery.copyToArchive")(function*(contents: Contents, archive: string) {
  const entries = new Map<string, { key: string; sha256: string; bytes: number }>()

  for (const file of contents.files) {
    if (file.deletedAt === null) {
      entries.set(blobKey(file), { key: blobKey(file), sha256: file.sha256, bytes: file.bytes })
    }
  }

  for (const item of contents.products ?? []) {
    entries.set(productKey(item), { key: productKey(item), sha256: item.sha256, bytes: item.bytes })
  }

  const skipped = yield* recorded([...entries.values()])

  return yield* run(contents, archive, "copy", new Set(), { skipped, record })
})

/**
 * Read each archived blob once, to verify it or to restore it into the primary location. An existing destination is
 * read once and must match. `seen` carries the blobs already handled across the segments of one inventory.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transfer = Effect.fn("Recovery.transfer")(
  function*(contents: Contents, archive: string, mode: "verify" | "restore", seen: Set<string> = new Set()) {
    return yield* run(contents, archive, mode, seen, { skipped: new Set(), record: () => Effect.void })
  }
)
