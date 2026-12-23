/**
 * The daily refresh of catalog-priced AI profiles, and the owner notice before a price expires.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { profiles } from "@envoyos/ai/Schema"
import { Database } from "@envoyos/database/Database"
import { deployment } from "@envoyos/integrations/Authority"
import { send } from "@envoyos/notifications/Inbox"
import type { CatalogEntry } from "@envoyos/protocol/ai/Catalog"
import type { Pricing } from "@envoyos/protocol/ai/Profiles"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { catalogPrices, pricedProfile } from "./Catalog.ts"

// How long before a catalog price expires the owner hears about it.
const noticeWindow = 3 * 86400000

const sameRates = (left: typeof Pricing.Type, right: typeof Pricing.Type) => {
  const { revision: _left, expiresAt: _leftExpiry, ...leftRates } = left
  const { revision: _right, expiresAt: _rightExpiry, ...rightRates } = right

  return JSON.stringify(leftRates) === JSON.stringify(rightRates)
}

/**
 * Reprices every current catalog-priced profile from the models.dev catalog, in place: the profile revision stays,
 * so pinned callers keep resolving it. Changed rates get a new pricing revision, and every refreshed price gets a new
 * 30-day `expiresAt`. While the catalog is unreachable each profile keeps its last price. A price that expires
 * within 3 days, because the catalog stayed unreachable or no longer lists the model, sends the owner one inbox
 * notice per profile and expiry.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const refreshPrices = Effect.gen(function*() {
  const db = yield* Database
  const environment = yield* deployment
  const entries: ReadonlyArray<typeof CatalogEntry.Type> | undefined = yield* catalogPrices.pipe(
    Effect.tapCause((cause) => Effect.logWarning("Model price catalog refresh failed, keeping the last prices", cause)),
    Effect.orElseSucceed(() => undefined)
  )
  const now = yield* Clock.currentTimeMillis

  const rows = yield* db.select().from(profiles).where(and(
    eq(profiles.environment, environment),
    eq(profiles.current, true),
    sql`${profiles.config}->'pricing' ? 'expiresAt'`
  ))

  for (const row of rows) {
    const previous = row.config.pricing
    if (!previous) continue

    const priced = entries ? pricedProfile(row.config, entries, now).pricing : undefined
    const pricing = priced
      ? { ...priced, revision: sameRates(previous, priced) ? previous.revision : previous.revision + 1 }
      : previous

    yield* db.transaction((tx) =>
      Effect.gen(function*() {
        // The same lock as a profile save, so a refresh never overwrites a revision saved meanwhile.
        const lock = JSON.stringify(["ai-profiles", row.owner, environment])

        yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lock},0))`)

        if (pricing !== previous) {
          yield* tx.update(profiles).set({ config: { ...row.config, pricing } }).where(
            and(eq(profiles.id, row.id), eq(profiles.current, true))
          )
        }

        if (pricing.expiresAt === undefined || pricing.expiresAt > now + noticeWindow) return

        yield* send(tx, row.owner, {
          app: "system",
          platform: true,
          category: "intelligence",
          dedupe: "ai.prices:" + row.name + ":" + pricing.expiresAt,
          urgency: "normal",
          title: "Model prices expire soon",
          summary: "Prices for " + row.name + " expire on " + new Date(pricing.expiresAt).toISOString().slice(0, 10) +
            ". Open Models and save the profile to refresh them."
        })
      })
    )
  }
})
