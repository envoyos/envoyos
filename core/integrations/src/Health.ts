/**
 * Account health and periodic consent checks independent of application reads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { publish } from "@envoyos/events/Outbox"
import { and, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { credential } from "./Access.ts"
import { type Principal, reject } from "./Authority.ts"
import { connectionPatch } from "./Failures.ts"
import { identify } from "./providers/Operations.ts"
import { connections } from "./Schema.ts"

/**
 * A transport outage marks the account degraded. Revoked consent blocks subsequent requests.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const test = Effect.fn("Accounts.test")(function*(principal: Principal, id: string) {
  const db = yield* Database
  const [row] = yield* db.select().from(connections).where(
    and(eq(connections.id, id), eq(connections.owner, principal.owner))
  )

  if (!row || row.state !== "active") return yield* reject("Denied")

  if (row.provider === "openapi" && !row.oauthClient) return yield* reject("UnsupportedScope")
  const result = yield* Effect.result(
    credential(principal, id, row.revision).pipe(
      // Imported APIs have no identity endpoint, so a credential that reads or refreshes is the proof of access.
      Effect.flatMap((access) =>
        row.oauthClient
          ? Effect.succeed({ subject: row.subject })
          : identify(row.provider, { ...access, oauth: row.expires !== null })
      )
    )
  )
  const checked = yield* Clock.currentTimeMillis

  // Only two answers prove lost consent: a different subject, or a 401 for a credential that read successfully.
  // Credential failures are never `ProviderError`, so an `Unauthorized` here came from `identify`.
  const revoked = result._tag === "Success" ?
    !(row.provider === "resend" && row.expires !== null) && result.success.subject !== row.subject :
    result.failure._tag === "ProviderError" && result.failure.reason === "Unauthorized"
  const health = revoked
    ? "consent"
    : result._tag === "Success"
    ? "healthy"
    : "degraded"

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [current] = yield* tx.update(connections).set({
      checked,
      health,
      ...revoked && connectionPatch(row, { _tag: "Consent" }, checked, 1)
    }).where(and(eq(connections.id, id), eq(connections.revision, row.revision))).returning({
      health: connections.health
    })

    if (!current) return yield* reject("Conflict")

    if (health !== row.health) {
      yield* publish(tx, { name: "connection.health", app: "system", id, trace: principal.trace })
    }

    return { id, checked, health }
  }))
})

// A provider account is checked every 15 minutes. An imported OAuth credential is refreshed in the minute before it
// expires, at most once per 15 seconds.
const recheckMs = 900000
const refreshWindowMs = 60000
const refreshSpacingMs = 15000

/**
 * The `Integrations.health` scheduler task. Reserves due checks across scheduler instances: provider accounts not
 * checked for 15 minutes, and imported OAuth credentials within a minute of expiry. A connection whose `checked` was
 * cleared, as a 401 does, is checked first, on the next pass.
 *
 * Returns `Worked` when it claimed a full batch, otherwise `Idle` until the next connection falls due.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const probe = Effect.fn("Accounts.probe")(function*(apps: ReadonlyArray<string>, concurrency = 2) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const batch = concurrency * 2

  const accounts = yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.select({ id: connections.id, owner: connections.owner }).from(connections).where(and(
      eq(connections.state, "active"),
      or(
        and(isNull(connections.routes), or(isNull(connections.checked), lt(connections.checked, now - recheckMs))),
        and(
          isNotNull(connections.oauthClient),
          lt(connections.expires, now + refreshWindowMs),
          or(isNull(connections.checked), lt(connections.checked, now - refreshSpacingMs))
        )
      )
    )).orderBy(sql`${connections.checked} asc nulls first`).limit(batch).for("update", { skipLocked: true })

    for (const row of rows) yield* tx.update(connections).set({ checked: now }).where(eq(connections.id, row.id))

    return rows
  }))

  yield* Effect.forEach(accounts, (account) =>
    test({
      apps,
      owner: account.owner,
      fresh: false,
      trace: randomUUID()
    }, account.id).pipe(Effect.catch((error) => Effect.logWarning("Account health check unavailable", error))), {
    concurrency,
    discard: true
  })

  if (accounts.length === batch) return Scheduler.Outcome.Worked()

  const [next] = yield* db.select({
    periodic: sql<number | null>`min(coalesce(${connections.checked} + ${recheckMs}, 0))
      filter (where ${connections.routes} is null)`.mapWith(Number),
    expiring: sql<number | null>`min(greatest(${connections.expires} - ${refreshWindowMs},
      coalesce(${connections.checked}, 0) + ${refreshSpacingMs}))
      filter (where ${connections.oauthClient} is not null and ${connections.expires} is not null)`.mapWith(Number)
  }).from(connections).where(eq(connections.state, "active"))

  return Scheduler.idleUntil(next?.periodic, next?.expiring)
})
