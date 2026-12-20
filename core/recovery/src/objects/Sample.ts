/**
 * Spot check of the archive ledger. Each capture reads back the least recently verified objects, so every archived
 * byte is read about once every 100 captures.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { and, asc, eq, gt, lt, or, sql } from "drizzle-orm"
import { Clock, Context, Effect } from "effect"

import { archived } from "../Schema.ts"
import { InventoryError, type snapshot } from "./Checkpoint.ts"
import { blobKey, forget, productKey, record } from "./Ledger.ts"

/**
 * Bytes one capture reads back: the larger of `share` of all archived bytes and `minimum`.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const sampleBudget = { share: 0.01, minimum: 256 * 1024 ** 2 }

/**
 * The sample budget in effect. Tests set it to zero to observe a capture without the spot check.
 *
 * @stability unstable
 * @category references
 * @since 0.0.1
 */
export const SampleBudget = Context.Reference<{ readonly share: number; readonly minimum: number }>(
  "@envoyos/recovery/objects/Sample/SampleBudget",
  { defaultValue: () => sampleBudget }
)

const page = 100

/**
 * Read back the least recently verified archive objects until the budget is spent. Only rows verified before
 * `started`, the start of the capture, qualify: objects copied or checked during the capture are not read again. A
 * match refreshes `verified_at`.
 * A missing or changed object loses its ledger row and is copied again from the source in the same run. When the
 * source is gone too, the capture fails with `Integrity`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sample = Effect.fn("Recovery.sample")(
  function*(contents: Pick<typeof snapshot.Type, "files" | "products">, archive: string, started: number) {
    const db = yield* Database
    const provider = yield* StorageProvider
    const budget = yield* SampleBudget
    const [{ total }] = yield* db.select({ total: sql<string>`coalesce(sum(${archived.bytes}), 0)::text` })
      .from(archived)
    const limit = Math.max(Math.ceil(Number(total) * budget.share), budget.minimum)
    let sources: Map<string, { location: string; key: string }> | undefined
    let after: { verifiedAt: number; key: string } | undefined
    let read = 0

    const source = (key: string) => {
      sources ??= new Map([
        ...contents.files.map((file) => [blobKey(file), file] as const),
        ...(contents.products ?? []).map((item) =>
          [productKey(item), { location: provider.primary, key: "products/" + item.app + "/" + item.key }] as const
        )
      ])

      return sources.get(key)
    }

    while (read < limit) {
      const rows = yield* db.select().from(archived).where(and(
        lt(archived.verifiedAt, started),
        after && or(
          gt(archived.verifiedAt, after.verifiedAt),
          and(eq(archived.verifiedAt, after.verifiedAt), gt(archived.key, after.key))
        )
      )).orderBy(asc(archived.verifiedAt), asc(archived.key)).limit(page)

      if (!rows.length) break

      for (const row of rows) {
        if (read >= limit) break

        after = row
        read += row.bytes

        const stored = yield* provider.verify(archive, row.key).pipe(
          Effect.catch((error) => error.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(error))
        )

        if (stored?.size === row.bytes && stored.sha256 === row.sha256) {
          yield* db.update(archived).set({ verifiedAt: yield* Clock.currentTimeMillis }).where(
            eq(archived.key, row.key)
          )
          continue
        }

        yield* forget(row.key, row.sha256)

        const origin = source(row.key)

        if (!origin) return yield* new InventoryError({ reason: "Integrity", ids: [] })
        if (stored) yield* provider.remove(archive, row.key)

        const copied = yield* provider.copy(origin.location, origin.key, archive, row.key, row.bytes).pipe(
          Effect.catch((error) => error.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(error))
        )

        if (copied?.size !== row.bytes || copied.sha256 !== row.sha256) {
          return yield* new InventoryError({ reason: "Integrity", ids: [] })
        }

        yield* record(row.key, row.sha256, row.bytes)
      }
    }

    return { bytes: read }
  }
)
