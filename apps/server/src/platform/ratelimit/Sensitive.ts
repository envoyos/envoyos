/**
 * Durable attempt limits shared by API processes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { capacity } from "@envoyos/limits/Policy"
import { RateLimited } from "@envoyos/sdk/Errors"
import { sql } from "drizzle-orm"
import { Context, Effect } from "effect"
import { HttpEffect, HttpServerResponse } from "effect/http"

import { limits } from "./Schema.ts"

/**
 * The hashed client key of the current request, for per-client attempt limits.
 * @internal
 */
export const RateClient = Context.Reference<string>("RateClient", { defaultValue: () => "unknown" })

// Operations anyone may call also count toward an aggregate of ten times the client limit, which bounds a
// distributed guess. Operations that need a session count per client only. Anonymous callers reach them too, before
// the session check, so a shared aggregate would let a flood lock the owner out of approving a device.
const anonymous = (bucket: string) => ({ bucket, limit: 30, aggregate: true })
const signedIn = (bucket: string, limit = 30) => ({ bucket, limit, aggregate: false })

const buckets: ReadonlyMap<string, { readonly bucket: string; readonly limit: number; readonly aggregate: boolean }> =
  new Map([
    ["begin", anonymous("login")],
    ["password", anonymous("login")],
    ["finish", anonymous("login")],
    ["codes", signedIn("login")],
    // A confirmation checks the same password and passkeys as a sign-in, so it shares that budget.
    ["confirm-begin", anonymous("login")],
    ["confirm", anonymous("login")],
    ["pair", anonymous("pairing")],
    ["poll", anonymous("poll")],
    ["inspect", signedIn("pairing")],
    ["approve", signedIn("pairing")],
    ["verify-invite", anonymous("invitation")],
    ["claim", signedIn("invitation")],
    ["share-redeem", anonymous("redemption")],
    // A recipient reads a shared collection item by item, so share access allows more than a guess would need.
    ["share-access", signedIn("share-access", 120)]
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
  const policy = buckets.get(operation)
  if (!policy) return 0

  return yield* charge(policy.bucket, policy.limit, yield* RateClient, { aggregate: policy.aggregate })
})

/**
 * Refuses a request that `retryAfter` held back, with the standard failure body and a `retry-after` header.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const rateLimited = Effect.fnUntraced(function*(retry: number) {
  yield* HttpEffect.appendPreResponseHandler((_, response) =>
    Effect.succeed(HttpServerResponse.setHeader(response, "retry-after", String(retry)))
  )

  return yield* new RateLimited({ retryAfter: Math.min(retry, 3600) })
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
