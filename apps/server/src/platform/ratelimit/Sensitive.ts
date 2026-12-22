/**
 * Durable attempt limits shared by API processes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { capacity } from "@envoyos/limits/Policy"
import { sql } from "drizzle-orm"
import { Context, Effect } from "effect"

import { limits } from "./Schema.ts"

/**
 * The hashed client key of the current request, for per-client attempt limits.
 * @internal
 */
export const RateClient = Context.Reference<string>("RateClient", { defaultValue: () => "unknown" })

const buckets: ReadonlyMap<string, string> = new Map([
  ["begin", "login"],
  ["password", "login"],
  ["finish", "login"],
  ["codes", "login"],
  ["pair", "pairing"],
  ["poll", "poll"],
  ["inspect", "pairing"],
  ["approve", "pairing"],
  ["rotate", "pairing"],
  ["claim", "invitation"],
  ["invite", "invitation"],
  ["email-invite", "invitation"],
  ["verify-invite", "invitation"],
  ["confirm", "invitation"],
  ["share-redeem", "redemption"],
  ["share-create", "publication"]
])

// Commit the attempt separately so a rejected command cannot roll back its counter.
/**
 * Charges a sensitive attempt before the command transaction and returns a retry delay in seconds.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const retryAfter = Effect.fn("Admission.sensitive")(function*(operation: string) {
  const bucket = buckets.get(operation)
  if (!bucket) return 0

  return yield* charge(bucket, 30, yield* RateClient)
})

/**
 * Charges a shared window using the database clock: the per-client row, then the aggregate row at ten times the limit.
 * With `aggregate: false` only the client row is written, and the caller counts the aggregate itself. Closed windows
 * are cleared when an aggregate window opens and by retention.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const charge = Effect.fnUntraced(function*(
  scope: string,
  limit: number,
  client: string,
  options?: { readonly aggregate?: boolean | undefined }
) {
  const db = yield* Database
  const now = sql`floor(extract(epoch from statement_timestamp()) * 1000)::bigint`
  const count = Effect.fnUntraced(function*(bucket: string, limit: number) {
    const [row] = yield* db.insert(limits).values({ bucket, until: sql`${now}+60000`, used: 1 }).onConflictDoUpdate({
      target: limits.bucket,
      set: {
        used: sql`case when ${limits.until} <= ${now} then 1 else least(${limits.used} + 1, ${limit + 1}) end`,
        until: sql`case when ${limits.until} <= ${now} then ${now}+60000 else ${limits.until} end`
      }
    }).returning({ used: limits.used, remaining: sql<number>`${limits.until}-${now}`.mapWith(Number) })
    if (bucket === scope && row.used === 1) {
      yield* db.delete(limits).where(sql`${limits.until} <= ${now}`)
    }
    return capacity({ scope: bucket, unit: "requests", limit, settled: row.used }, 0).blocked
      ? Math.max(1, Math.ceil(row.remaining / 1000))
      : 0
  })
  const delay = yield* count(scope + ":" + client, limit)
  if (delay || options?.aggregate === false) return delay

  return yield* count(scope, limit * 10)
})
