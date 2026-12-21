/**
 * Registers the reference apps' share, search and demo record sources when fixtures are enabled.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { eq } from "drizzle-orm"
import { Effect, Layer } from "effect"

import { DemoRecords } from "../identity/DemoRecords.ts"
import { ShareSources, type TextSource } from "../identity/ShareSources.ts"
import { SearchSources } from "../workspace/SearchSources.ts"
import { demoStore } from "./Demo.ts"
import { alphaItems, betaItems } from "./Schema.ts"
import { fixtureProviders } from "./Search.ts"

const text = (table: typeof alphaItems | typeof betaItems): TextSource => (id) =>
  Effect.gen(function*() {
    const tx = yield* CurrentTransaction
    return yield* tx.select({ message: table.message }).from(table).where(eq(table.id, id)).for("share").pipe(
      Effect.map(([row]) => row?.message)
    )
  })

/**
 * Provides the alpha and beta entries of every fixture reference. Production never builds this layer.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const fixtureSources = Layer.mergeAll(
  Layer.succeed(DemoRecords, demoStore),
  Layer.succeed(ShareSources, new Map([["alpha", text(alphaItems)], ["beta", text(betaItems)]])),
  Layer.succeed(SearchSources, new Map([["alpha", fixtureProviders("alpha")], ["beta", fixtureProviders("beta")]]))
)
