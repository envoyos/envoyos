/**
 * Application capability policy shared by transport and job boundaries.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { and, eq, inArray } from "drizzle-orm"
import { Effect } from "effect"

import type { Database, Transaction } from "./Database.ts"
import { blockedCapabilities } from "./schema/Workloads.ts"

/**
 * A multi-app grant is unavailable while any app in its scope is blocked.
 *
 * @category predicates
 * @stability experimental
 * @since 0.0.1
 */
export const blocked = Effect.fnUntraced(function*(
  db: Database["Service"] | Transaction,
  capability: typeof blockedCapabilities.$inferSelect.capability,
  apps: ReadonlyArray<string>
) {
  const [match] = yield* db.select().from(blockedCapabilities).where(and(
    eq(blockedCapabilities.capability, capability),
    inArray(blockedCapabilities.app, apps)
  )).limit(1)
  return match !== undefined
})
