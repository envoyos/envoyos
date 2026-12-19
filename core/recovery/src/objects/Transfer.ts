/**
 * Content-addressed transfers between the application and a separately authorized repository.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect } from "effect"

import { type inventory, InventoryError } from "./Checkpoint.ts"
import { transferProduct } from "./Products.ts"

type File = typeof inventory.Type["files"][number]

const transferBlob = Effect.fnUntraced(
  function*(file: File, archive: string, mode: "copy" | "verify" | "restore") {
    const provider = yield* StorageProvider
    const archived = { location: archive, key: "content/" + file.blobId + "/" + file.sha256 }
    const source = mode === "copy" ? file : archived
    const destination = mode === "restore" ? file : archived

    if (file.location === archive) return yield* new InventoryError({ reason: "Conflict", ids: [file.id] })

    const existing = yield* provider.head(destination.location, destination.key).pipe(
      Effect.catch((error) => error.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(error))
    )

    if (!existing) {
      if (mode === "verify") return yield* new ProviderError({ reason: "Missing" })

      yield* provider.copy(source.location, source.key, destination.location, destination.key, file.bytes)
    }

    const verified = yield* provider.verify(destination.location, destination.key)

    if (verified.size !== file.bytes || verified.sha256 !== file.sha256) {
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

/**
 * Read each physical blob once. A missing shared blob invalidates every version using it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transfer = Effect.fn("Recovery.transfer")(
  function*(snapshot: typeof inventory.Type, archive: string, mode: "copy" | "verify" | "restore") {
    const live = snapshot.files.filter((file) => file.deletedAt === null)
    const unique = new Map(live.map((file) => [file.blobId, file]))
    const missing = new Set<string>()
    let bytes = 0

    for (const file of unique.values()) {
      yield* transferBlob(file, archive, mode).pipe(
        Effect.catchTag("ProviderError", (error) => {
          if (error.reason !== "Missing") return Effect.fail(error)

          missing.add(file.blobId)
          return Effect.void
        })
      )

      bytes += file.bytes
    }

    if (missing.size) {
      const ids = live.filter((file) => missing.has(file.blobId)).map((file) => file.id)

      return yield* new InventoryError({ reason: "Missing", ids })
    }

    const products = snapshot.products ?? []

    for (const product of products) {
      yield* transferProduct(product, archive, mode)
      bytes += product.bytes
    }

    return { count: live.length + products.length, bytes }
  }
)
