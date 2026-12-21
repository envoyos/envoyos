/**
 * Owner-visible connection metadata: listing and renaming.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { lastUsedAt } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import type { rename } from "@envoyos/protocol/Integrations"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { owned, summary } from "../Access.ts"
import { type Principal, reject } from "../Authority.ts"
import { connections } from "../Schema.ts"

/**
 * Lists owner-visible metadata only.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Accounts.list")(function*(owner: OwnerId, id?: string) {
  const db = yield* Database
  const rows = yield* db.select({
    account: connections,
    createdAt: vault.createdAt,
    rotatedAt: vault.rotatedAt,
    credentialUsedAt: lastUsedAt
  }).from(connections)
    .innerJoin(vault, and(eq(vault.id, connections.credential), eq(vault.owner, owner)))
    .where(id ? owned(owner, id) : eq(connections.owner, owner))

  return rows.map(({ account, ...dates }) => ({ ...summary(account), ...dates }))
})

/**
 * Edits presentation without changing the identity used by queued jobs.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const label = Effect.fn("Accounts.rename")(
  function*(principal: Principal, id: string, request: typeof rename.Type) {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.update(connections).set(request).where(owned(principal.owner, id)).returning()

      if (!row) return yield* reject("Missing")

      yield* publish(tx, { app: "system", name: "connection.updated", id, trace: principal.trace })

      return summary(row)
    }))
  }
)
