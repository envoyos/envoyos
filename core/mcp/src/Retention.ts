/**
 * Retention targets for MCP activity and expired authorization state.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { eq, inArray, lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import type { SqlError } from "effect/sql/SqlError"

import { clients, invocations, programs, refreshTokens, requests, sessions } from "./Schema.ts"

/**
 * Deletes invocation audit rows started before `before`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneInvocations: Prune<EffectDrizzleQueryError> = Effect.fn("Mcp.pruneInvocations")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(invocations).where(inArray(
      invocations.id,
      db.select({ id: invocations.id }).from(invocations).where(lt(invocations.started, before))
        .orderBy(invocations.started).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: invocations.id })

    return removed.length
  }
)

const pruneRequests = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(requests).where(inArray(
    requests.digest,
    tx.select({ digest: requests.digest }).from(requests).where(lt(requests.expires, before))
      .orderBy(requests.expires).limit(limit).for("update", { skipLocked: true })
  )).returning({ digest: requests.digest })

  return removed.length
})

const pruneSessions = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(sessions).where(inArray(
    sessions.id,
    tx.select({ id: sessions.id }).from(sessions).where(lt(sessions.expires, before))
      .orderBy(sessions.expires).limit(limit).for("update", { skipLocked: true })
  )).returning({ id: sessions.id })

  return removed.length
})

// A spent token must outlive its use while the grant lives: replaying it revokes the grant. Once the grant has expired,
// the exchange refuses every token before it looks at `spent`, so the grant's expiry is the clock.
const pruneRefreshTokens = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const dead = yield* tx.select({ digest: refreshTokens.digest }).from(refreshTokens)
    .innerJoin(clients, eq(clients.id, refreshTokens.client))
    .where(lt(clients.expires, before))
    .limit(limit)
    .for("update", { of: refreshTokens, skipLocked: true })

  if (!dead.length) return 0

  yield* tx.delete(refreshTokens).where(inArray(refreshTokens.digest, dead.map((row) => row.digest)))

  return dead.length
})

// Each step keeps its own integration receipt key, so a program key reused after this row goes still finds its
// earlier receipts until execution retention removes them.
const prunePrograms = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(programs).where(inArray(
    programs.key,
    tx.select({ key: programs.key }).from(programs).where(lt(programs.expires, before))
      .orderBy(programs.expires).limit(limit).for("update", { skipLocked: true })
  )).returning({ key: programs.key })

  return removed.length
})

/**
 * Deletes authorization requests, sessions and programs that expired before `before`, and the refresh tokens of grants
 * that expired before it. Tokens of a live grant stay, spent or not.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneExpired: Prune<EffectDrizzleQueryError | SqlError> = Effect.fn("Mcp.pruneExpired")(
  function*(before, limit) {
    const db = yield* Database

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        let removed = 0

        for (const prune of [pruneRequests, pruneSessions, pruneRefreshTokens, prunePrograms]) {
          if (removed >= limit) break

          removed += yield* prune(tx, before, limit - removed)
        }

        return removed
      })
    )
  }
)

/**
 * Deletes clients that expired before `before`, revoked or not. Their grants, sessions, invocations and refresh tokens
 * cascade. The runner passes the `activity` window, so every invocation of a removed client is already older than it.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneClients: Prune<EffectDrizzleQueryError> = Effect.fn("Mcp.pruneClients")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(clients).where(inArray(
      clients.id,
      db.select({ id: clients.id }).from(clients).where(lt(clients.expires, before))
        .orderBy(clients.expires).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: clients.id })

    return removed.length
  }
)
