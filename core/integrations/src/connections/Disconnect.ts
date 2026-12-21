/**
 * Disconnection: local grants are disabled first, then the provider grant is revoked where the provider allows it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { audit } from "@envoyos/identity/Contract"
import { vault } from "@envoyos/identity/Schema"
import { oauthProvider } from "@envoyos/protocol/Integrations"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { owned, read } from "../Access.ts"
import { authority, fresh, type Principal, reject } from "../Authority.ts"
import * as ApiClients from "../providers/ApiClients.ts"
import * as OAuth from "../providers/OAuth.ts"
import { bindings, connections } from "../Schema.ts"
import { list } from "./Metadata.ts"

/**
 * Disables local grants before attempting provider revocation. Manual key revocation stays explicit.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const disconnect = Effect.fn("Accounts.disconnect")(function*(principal: Principal, id: string) {
  yield* fresh(principal)

  const db = yield* Database
  const change = yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select().from(connections).where(owned(principal.owner, id)).for("update")

    if (!row) return yield* reject("Missing")
    if (row.state === "disconnected") return null

    const remote = row.oauthClient || row.expires !== null && Schema.is(oauthProvider)(row.provider)
      ? yield* read(tx, principal, row).pipe(Effect.option)
      : undefined
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)

    yield* tx.update(vault).set({ suspended: true }).where(eq(vault.id, row.credential))
    yield* tx.update(bindings).set({ active: false, revision: sql`${bindings.revision}+1` }).where(
      eq(bindings.connection, id)
    )
    yield* tx.update(connections).set({
      state: "disconnected",
      revision: row.revision + 1,
      revocation: remote ? "pending" : "manual"
    }).where(eq(connections.id, id))

    yield* asPrincipal(audit("connection.disconnect", id))
    yield* publish(tx, { app: "system", id, name: "connection.disconnected", trace: principal.trace })

    return { remote, oauthClient: row.oauthClient, provider: row.provider, revision: row.revision + 1 }
  }))

  if (change?.remote) {
    const remote = change.remote
    const revoked = remote._tag === "Some" && (change.oauthClient
      ? yield* ApiClients.revoke(principal, change.oauthClient, remote.value.refresh ?? remote.value.access).pipe(
        Effect.isSuccess
      )
      : Schema.is(oauthProvider)(change.provider) &&
        (yield* OAuth.revoke(
          change.provider,
          change.provider === "github" ? remote.value.access : remote.value.refresh ?? remote.value.access
        ).pipe(Effect.isSuccess)))

    yield* db.update(connections).set({ revocation: revoked ? "confirmed" : "unverified" }).where(
      and(owned(principal.owner, id), eq(connections.revision, change.revision))
    )
  }

  return (yield* list(principal.owner, id))[0]
})
