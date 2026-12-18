/**
 * Connection secrets and refresh leases. Network requests never hold the database connection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { Credentials } from "@envoyos/identity/Credentials"
import { oauthProvider } from "@envoyos/protocol/Integrations"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"

import { context, type Principal, reject } from "./Authority.ts"
import * as ApiClients from "./providers/ApiClients.ts"
import * as OAuth from "./providers/OAuth.ts"
import { connections } from "./Schema.ts"

type Account = typeof connections.$inferSelect

const tokens = Schema.fromJsonString(
  Schema.Struct({ access: Schema.NonEmptyString, refresh: Schema.optionalKey(Schema.NonEmptyString) })
)

/** @internal */
export const summary = ({ credential: _, refreshUntil: __, oauthClient, ...account }: Account) => ({
  ...account,
  oauth: !!oauthClient
})

/** @internal */
export const owned = (owner: string, id: string) => and(eq(connections.owner, owner), eq(connections.id, id))

/** @internal */
export const read = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, row: Account) {
  const service = yield* Credentials
  const call = yield* context(tx, principal)

  return yield* service.use(
    call,
    row.credential,
    "integrations",
    row.id,
    (secret) =>
      Schema.decodeUnknownEffect(tokens)(Redacted.value(secret)).pipe(Effect.mapError(() => reject("Reauthorize")))
  )
})

/**
 * One caller owns refresh for up to 15 seconds. OAuth calls time out after 10 seconds.
 * A reconnect, disconnect or expired lease invalidates late provider responses.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const credential = Effect.fn("Accounts.credential")(
  function*(principal: Principal, id: string, revision?: number, rejected?: Redacted.Redacted<string>) {
    const db = yield* Database

    const claim = db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(connections).where(owned(principal.owner, id)).for("update")
      const now = yield* Clock.currentTimeMillis

      if (!row || row.state !== "active" || revision !== undefined && row.revision !== revision) {
        return yield* reject("Denied")
      }
      if ((row.cooldown ?? 0) > now) return yield* reject("Limited")
      if ((row.refreshUntil ?? 0) > now) return

      const token = yield* read(tx, principal, row)
      const stale = row.oauthClient && rejected && token.access === Redacted.value(rejected)
      if (!stale && (row.expires === null || row.expires > now + (token.refresh ? 60000 : 0))) {
        return { row, token, lease: null }
      }

      const lease = now + 15000
      yield* tx.update(connections).set({ refreshUntil: lease }).where(eq(connections.id, id))

      return { row, token, lease }
    }))

    let access = yield* claim
    while (!access) {
      yield* Effect.sleep("50 millis")
      access = yield* claim
    }

    const { row, token, lease } = access
    if (lease === null) return { account: summary(row), origin: row.origin, token: Redacted.make(token.access) }

    const leased = and(
      owned(principal.owner, id),
      eq(connections.revision, row.revision),
      eq(connections.refreshUntil, lease)
    )
    const rotated = yield* Effect.gen(function*() {
      if (!token.refresh) return null
      if (row.oauthClient) return yield* ApiClients.refresh(principal, row.oauthClient, token.refresh)
      if (Schema.is(oauthProvider)(row.provider)) return yield* OAuth.refresh(row.provider, token.refresh)
      return null
    }).pipe(
      Effect.catchIf(
        (error) => error._tag === "IntegrationError" && error.reason === "Reauthorize",
        () => Effect.succeed(null)
      ),
      Effect.onError(() => db.update(connections).set({ refreshUntil: null }).where(leased).pipe(Effect.orDie))
    )

    const result = yield* db.transaction((tx) => Effect.gen(function*() {
      const [current] = yield* tx.select().from(connections).where(leased).for("update")
      if (!current || current.state !== "active" || lease <= (yield* Clock.currentTimeMillis)) {
        return yield* reject("Conflict")
      }

      if (!rotated || rotated.scopes && row.scopes.some((scope) => !rotated.scopes?.includes(scope))) {
        yield* tx.update(connections).set({
          state: "reauthorize",
          health: "consent",
          revision: row.revision + 1,
          refreshUntil: null
        })
          .where(eq(connections.id, id))
        yield* publish(tx, { app: "system", name: "connection.health", id })

        return null
      }

      const service = yield* Credentials
      const call = yield* context(tx, principal)
      const updated = Redacted.make(JSON.stringify({ access: rotated.access, refresh: rotated.refresh }))

      yield* service.replace(call, row.credential, "integrations", row.id, updated)
      yield* tx.update(connections).set({ expires: rotated.expires, refreshUntil: null }).where(eq(connections.id, id))

      return { account: summary(current), origin: row.origin, token: Redacted.make(rotated.access) }
    }))

    if (!result) return yield* reject("Reauthorize")

    return result
  }
)
