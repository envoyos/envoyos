/**
 * Named AI connections. Credentials never cross the vault boundary in API responses.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { Credentials, lastUsedAt } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { authority, deployment, type Principal } from "@envoyos/integrations/Authority"
import type * as Connections from "@envoyos/protocol/ai/Connections"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import { and, eq, inArray } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { reject } from "./Errors.ts"
import { discover } from "./providers/Transport.ts"
import { connections } from "./Schema.ts"

/**
 * Older profiles can still use and manage keys created before named connections.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const list = Effect.fn("AI.connections")(function*(principal: Principal) {
  const db = yield* Database
  const environment = yield* deployment
  const prefix = environment + ":"

  const rows = yield* db.select({
    id: vault.id,
    purpose: vault.purpose,
    suspended: vault.suspended,
    createdAt: vault.createdAt,
    rotatedAt: vault.rotatedAt,
    lastUsedAt,
    name: connections.name
  }).from(vault).leftJoin(
    connections,
    and(eq(connections.id, vault.id), eq(connections.owner, vault.owner), eq(connections.environment, environment))
  ).where(and(
    eq(vault.owner, principal.owner),
    eq(vault.service, "ai"),
    inArray(vault.purpose, Profiles.providers.literals.map((provider) => prefix + provider))
  )).orderBy(connections.name, vault.id)

  return yield* Effect.forEach(
    rows,
    Effect.fnUntraced(function*(row) {
      const provider = yield* Schema.decodeUnknownEffect(Profiles.providers)(row.purpose.slice(prefix.length))

      return {
        id: row.id,
        provider,
        enabled: !row.suspended,
        name: row.name ?? provider + " " + row.id.slice(0, 8),
        createdAt: row.createdAt,
        rotatedAt: row.rotatedAt,
        lastUsedAt: row.lastUsedAt
      }
    })
  )
})

/**
 * Add a named credential. Concurrent duplicate names roll back the vault write.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const add = Effect.fn("AI.addConnection")(
  function*(principal: Principal, input: typeof Connections.newConnection.Type) {
    if (!principal.fresh) return yield* reject("Denied")

    const db = yield* Database
    const credentials = yield* Credentials
    const environment = yield* deployment

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const id = yield* asPrincipal(credentials.store("ai", environment + ":" + input.provider, input.key))
      const [saved] = yield* tx.insert(connections).values({
        id,
        name: input.name,
        owner: principal.owner,
        environment
      })
        .onConflictDoNothing().returning()

      if (!saved) return yield* reject("Conflict")

      return { id }
    }))
  }
)

/**
 * Preserve profile references when replacing keys or changing availability.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const update = Effect.fn("AI.updateConnection")(
  function*(principal: Principal, id: string, input: typeof Connections.changeConnection.Type) {
    if (!principal.fresh) return yield* reject("Denied")

    const db = yield* Database
    const credentials = yield* Credentials
    const environment = yield* deployment
    const purpose = environment + ":" + input.provider

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)

      if ("key" in input) {
        yield* asPrincipal(credentials.replace(id, "ai", purpose, input.key))
      } else {
        const [saved] = yield* tx.update(vault).set({ suspended: !input.enabled }).where(and(
          eq(vault.id, id),
          eq(vault.owner, principal.owner),
          eq(vault.service, "ai"),
          eq(vault.purpose, purpose)
        )).returning({ id: vault.id })

        if (!saved) return yield* reject("Invalid")

        yield* asPrincipal(audit(input.enabled ? "ai.enableConnection" : "ai.disableConnection", id))
      }

      return { id }
    }))
  }
)

/**
 * Probe the provider outside the transaction without sending prompts or starting a generation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const test = Effect.fn("AI.testConnection")(
  function*(principal: Principal, id: string, provider: typeof Profiles.providers.Type) {
    if (!principal.fresh) return yield* reject("Denied")

    const db = yield* Database
    const credentials = yield* Credentials
    const environment = yield* deployment
    const key = yield* db.transaction((tx) => Effect.gen(function*() {
      return yield* authority(tx, principal, yield* Clock.currentTimeMillis)(
        credentials.use(id, "ai", environment + ":" + provider, Effect.succeed)
      )
    }))

    return yield* discover(provider, key)
  }
)
