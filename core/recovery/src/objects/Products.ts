/**
 * Capture application-owned objects outside the managed file catalogue.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect } from "effect"

import { type inventory, InventoryError } from "./Checkpoint.ts"

type Product = NonNullable<typeof inventory.Type["products"]>[number]

/**
 * List the product namespace in provider order on both sides of the database checkpoint.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const listProducts = Effect.fnUntraced(function*() {
  const provider = yield* StorageProvider
  const items: Array<{ key: string; size: number; modified: number; etag?: string }> = []
  let cursor: string | undefined

  do {
    const page = yield* provider.list(provider.primary, "products/", cursor)

    for (const item of page.items) {
      if (!item.etag) return yield* new InventoryError({ reason: "Mismatch", ids: [] })
      items.push(item)
    }

    cursor = page.next
  } while (cursor)

  return items
})

/**
 * Preserve the media type and hash the original bytes independently of S3 multipart ETags.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const describeProducts = Effect.fnUntraced(function*(items: Effect.Success<ReturnType<typeof listProducts>>) {
  const provider = yield* StorageProvider
  const products: Array<Product> = []

  for (const item of items) {
    const [, app, ...parts] = item.key.split("/")
    const key = parts.join("/")

    if (!app || !key) return yield* new InventoryError({ reason: "Mismatch", ids: [] })

    const { contentType, bytes } = yield* provider.product(app).head(key)
    const { size, sha256 } = yield* provider.verify(provider.primary, item.key)

    if (size !== item.size || size !== bytes) return yield* new InventoryError({ reason: "Mismatch", ids: [] })

    products.push({ app, key, contentType, bytes, sha256 })
  }

  return products
})

/**
 * Restore only missing objects. Conflicting keys in the replacement bucket stop the drill.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transferProduct = Effect.fnUntraced(
  function*(item: Product, archive: string, mode: "copy" | "verify" | "restore") {
    const provider = yield* StorageProvider
    const key = "products/" + item.app + "/" + item.key
    const stored = "product-content/" + item.sha256
    const location = mode === "restore" ? provider.primary : archive
    const destination = mode === "restore" ? key : stored

    if (mode !== "verify") {
      const existing = yield* provider.head(location, destination).pipe(
        Effect.catch((error) => error.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(error))
      )

      if (!existing) {
        if (mode === "copy") yield* provider.copy(provider.primary, key, archive, stored, item.bytes)
        else yield* provider.copy(archive, stored, provider.primary, key, item.bytes, item.contentType)
      }
    }

    const result = yield* provider.verify(location, destination)

    if (result.size !== item.bytes || result.sha256 !== item.sha256) {
      return yield* new InventoryError({ reason: "Integrity", ids: [] })
    }

    if (mode === "restore") {
      const restored = yield* provider.product(item.app).head(item.key)

      if (restored.contentType !== item.contentType) return yield* new InventoryError({ reason: "Integrity", ids: [] })
    }
  }
)
