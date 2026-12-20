/**
 * Capture application-owned objects outside the managed file catalogue.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { inArray } from "drizzle-orm"
import { Effect } from "effect"

import { productDigests } from "../Schema.ts"
import { type inventory, InventoryError } from "./Checkpoint.ts"
import { productKey } from "./Ledger.ts"

type Product = typeof inventory.Type["products"][number]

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
 * Preserve the media type and hash the original bytes independently of S3 multipart ETags. A product whose ETag and
 * size match the recorded digest is not read again.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const describeProducts = Effect.fnUntraced(function*(items: Effect.Success<ReturnType<typeof listProducts>>) {
  const db = yield* Database
  const provider = yield* StorageProvider
  const products: Array<Product> = []
  const known = new Map<string, typeof productDigests.$inferSelect>()

  for (let start = 0; start < items.length; start += 1000) {
    const keys = items.slice(start, start + 1000).map((item) => item.key)

    for (const row of yield* db.select().from(productDigests).where(inArray(productDigests.key, keys))) {
      known.set(row.key, row)
    }
  }

  for (const item of items) {
    const [, app, ...parts] = item.key.split("/")
    const key = parts.join("/")

    if (!app || !key || !item.etag) return yield* new InventoryError({ reason: "Mismatch", ids: [] })

    const { contentType, bytes } = yield* provider.product(app).head(key)
    const cached = known.get(item.key)
    const unchanged = cached?.etag === item.etag && cached.bytes === item.size
      ? { size: cached.bytes, sha256: cached.sha256 }
      : undefined
    const digest = unchanged ?? (yield* provider.verify(provider.primary, item.key))

    if (digest.size !== item.size || digest.size !== bytes) {
      return yield* new InventoryError({ reason: "Mismatch", ids: [] })
    }

    if (!unchanged) {
      const row = { key: item.key, etag: item.etag, bytes: digest.size, sha256: digest.sha256 }

      yield* db.insert(productDigests).values(row).onConflictDoUpdate({ target: productDigests.key, set: row })
    }

    products.push({ app, key, contentType, bytes, sha256: digest.sha256 })
  }

  return products
})

/**
 * Copy product bytes to the archive, verify them there, or restore them. An existing destination is read once and
 * must match, so conflicting keys in the replacement bucket stop the drill.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transferProduct = Effect.fnUntraced(
  function*(item: Product, archive: string, mode: "copy" | "verify" | "restore") {
    const provider = yield* StorageProvider
    const key = "products/" + item.app + "/" + item.key
    const stored = productKey(item)
    const location = mode === "restore" ? provider.primary : archive
    const destination = mode === "restore" ? key : stored
    const existing = mode === "verify" || (yield* provider.head(location, destination).pipe(
      Effect.catch((error) => error.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(error))
    ))
    const result = existing
      ? yield* provider.verify(location, destination)
      : mode === "copy"
      ? yield* provider.copy(provider.primary, key, archive, stored, item.bytes)
      : yield* provider.copy(archive, stored, provider.primary, key, item.bytes, item.contentType)

    if (!result || result.size !== item.bytes || result.sha256 !== item.sha256) {
      return yield* new InventoryError({ reason: "Integrity", ids: [] })
    }

    if (mode === "restore") {
      const restored = yield* provider.product(item.app).head(item.key)

      if (restored.contentType !== item.contentType) return yield* new InventoryError({ reason: "Integrity", ids: [] })
    }
  }
)
