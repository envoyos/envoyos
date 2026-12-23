/**
 * Connection secrets and refresh leases. Network requests never hold the database connection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { Wakeups } from "@envoyos/database/Wakeups"
import { publish } from "@envoyos/events/Outbox"
import { Credentials } from "@envoyos/identity/Credentials"
import { OAuthProvider } from "@envoyos/protocol/Integrations"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Option, Random, Redacted, Schema } from "effect"

import { authority, IntegrationError, type Principal, reject } from "./Authority.ts"
import { classify, connectionPatch } from "./Failures.ts"
import * as ApiClients from "./providers/ApiClients.ts"
import * as OAuth from "./providers/OAuth.ts"
import { connections } from "./Schema.ts"

type Account = typeof connections.$inferSelect

const tokens = Schema.fromJsonString(
  Schema.Struct({ access: Schema.NonEmptyString, refresh: Schema.optionalKey(Schema.NonEmptyString) })
)

/**
 * Projects a connection row for display without its sealed credential, refresh lease or OAuth client ID.
 *
 * @internal
 */
export const summary = ({ credential: _, refreshUntil: __, oauthClient, ...account }: Account) => ({
  ...account,
  oauth: !!oauthClient
})

/**
 * Matches the connection with this ID when it belongs to the owner.
 *
 * @internal
 */
export const owned = (owner: OwnerId, id: string) => and(eq(connections.owner, owner), eq(connections.id, id))

/**
 * Opens the connection's sealed tokens as the principal. Tokens that no longer decode ask the owner to reauthorize.
 *
 * @internal
 */
export const read = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, row: Account) {
  const service = yield* Credentials
  const now = yield* Clock.currentTimeMillis
  const asPrincipal = authority(tx, principal, now)

  return yield* asPrincipal(
    service.use(
      row.credential,
      "integrations",
      row.id,
      (secret) =>
        Schema.decodeUnknownEffect(tokens)(Redacted.value(secret)).pipe(Effect.mapError(() => reject("Reauthorize")))
    )
  )
})

const recordFailure = Effect.fnUntraced(
  function*(principal: Principal, id: string, revision: number, failure: IntegrationError) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const jitter = yield* Random.nextBetween(1, 1.25)

    yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(connections).where(
        and(owned(principal.owner, id), eq(connections.revision, revision), eq(connections.state, "active"))
      ).for("update")

      if (!row) return

      const patch = connectionPatch(row, classify(failure), now, jitter)

      yield* tx.update(connections).set(patch).where(eq(connections.id, id))

      if (patch.health !== row.health) yield* publish(tx, { app: "system", name: "connection.health", id })
    }))
  }
)

/**
 * One caller owns refresh for up to 15 seconds. OAuth calls time out after 10 seconds. While another caller refreshes,
 * a token that has not expired is used as it is, and otherwise the caller waits for the refresh to end.
 * A reconnect, disconnect or expired lease invalidates late provider responses. A rate-limited or unavailable token
 * endpoint keeps the current token while it lasts, and otherwise cools the connection down without revoking it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const credential = Effect.fn("Accounts.credential")(
  function*(principal: Principal, id: string, revision?: number, rejected?: Redacted.Redacted<string>) {
    const db = yield* Database
    const wakeups = yield* Effect.serviceOption(Wakeups)

    const claim = db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(connections).where(owned(principal.owner, id)).for("update")
      const now = yield* Clock.currentTimeMillis

      if (!row || row.state !== "active" || revision !== undefined && row.revision !== revision) {
        return yield* reject("Denied")
      }
      if (row.cooldown !== null && row.cooldown > now) {
        return yield* new IntegrationError({ reason: "Limited", retryAfter: Math.ceil((row.cooldown - now) / 1000) })
      }

      const token = yield* read(tx, principal, row)
      const stale = token.refresh !== undefined && rejected !== undefined && token.access === Redacted.value(rejected)
      const refreshing = (row.refreshUntil ?? 0) > now

      // Refresh starts a minute early, so a caller that finds a refresh running can almost always use the old token.
      const margin = refreshing || !token.refresh ? 0 : 60000

      if (!stale && (row.expires === null || row.expires > now + margin)) {
        return { _tag: "Ready" as const, row, token, lease: null, stale }
      }
      if (refreshing) return { _tag: "Waiting" as const, wait: (row.refreshUntil ?? now) - now }

      const lease = now + 15000
      yield* tx.update(connections).set({ refreshUntil: lease }).where(eq(connections.id, id))

      return { _tag: "Ready" as const, row, token, lease, stale }
    }))

    let access = yield* claim
    let backoff = 50

    while (access._tag === "Waiting") {
      // A refresh that ends before the wait starts sends no wake, so the wait never outlasts the lease.
      // The `connection:<id>` NOTIFY is sent when the refresh lease ends. Without LISTEN, back off until the lease ends.
      if (Option.isSome(wakeups) && (yield* wakeups.value.listening)) {
        yield* wakeups.value.await("connection:" + id, access.wait)
      } else {
        yield* Effect.sleep(Math.min(backoff, access.wait))
        backoff = Math.min(backoff * 2, 1000)
      }

      access = yield* claim
    }

    const { row, token, lease, stale } = access
    const current = {
      account: summary(row),
      origin: row.origin,
      token: Redacted.make(token.access),
      refreshable: token.refresh !== undefined
    }

    if (lease === null) return current

    const leased = and(
      owned(principal.owner, id),
      eq(connections.revision, row.revision),
      eq(connections.refreshUntil, lease)
    )
    const refreshed = yield* Effect.gen(function*() {
      if (!token.refresh) return null
      if (row.oauthClient) return yield* ApiClients.refresh(principal, row.oauthClient, token.refresh)
      if (Schema.is(OAuthProvider)(row.provider)) return yield* OAuth.refresh(row.provider, token.refresh)
      return null
    }).pipe(
      Effect.catchIf(
        (error) => error._tag === "IntegrationError" && error.reason === "Reauthorize",
        () => Effect.succeed(null)
      ),
      // The lease also expires on its own, so a failed release only delays the next refresh.
      Effect.onError(() =>
        db.update(connections).set({ refreshUntil: null }).where(leased).pipe(
          Effect.catchCause((cause) => Effect.logWarning("Could not release the credential refresh lease", cause))
        )
      ),
      Effect.result
    )

    if (refreshed._tag === "Failure") {
      const failure = refreshed.failure
      const transient = failure._tag === "IntegrationError" &&
        (failure.reason === "Limited" || failure.reason === "Unavailable")

      if (!transient) return yield* Effect.fail(failure)

      const now = yield* Clock.currentTimeMillis

      // Refresh starts a minute early, so a busy token endpoint costs nothing while the current token lasts.
      if (!stale && row.expires !== null && row.expires > now) return current

      yield* recordFailure(principal, id, row.revision, failure)

      return yield* failure
    }

    const rotated = refreshed.success

    const result = yield* db.transaction((tx) => Effect.gen(function*() {
      const [current] = yield* tx.select().from(connections).where(leased).for("update")
      const now = yield* Clock.currentTimeMillis

      // The provider already rotated the refresh token, so it is stored even when the lease ran out, as long as no
      // other refresh took the lease since.
      if (!current || current.state !== "active") return yield* reject("Conflict")

      if (!rotated || rotated.scopes && row.scopes.some((scope) => !rotated.scopes?.includes(scope))) {
        yield* tx.update(connections).set(connectionPatch(row, { _tag: "Consent" }, now, 1)).where(
          eq(connections.id, id)
        )
        yield* publish(tx, { app: "system", name: "connection.health", id })

        return null
      }

      const service = yield* Credentials
      const asPrincipal = authority(tx, principal, now)
      const updated = Redacted.make(JSON.stringify({ access: rotated.access, refresh: rotated.refresh }))

      yield* asPrincipal(service.replace(row.credential, "integrations", row.id, updated))
      yield* tx.update(connections).set({ expires: rotated.expires, refreshUntil: null }).where(eq(connections.id, id))

      return {
        account: summary(current),
        origin: row.origin,
        token: Redacted.make(rotated.access),
        refreshable: rotated.refresh !== undefined
      }
    }))

    if (!result) return yield* reject("Reauthorize")

    return result
  }
)
