/**
 * Seals a verified provider account and records its connection. Provider identities and credential references never
 * come from app inputs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import type { Route } from "@envoyos/protocol/OpenApi"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { owned, summary } from "../Access.ts"
import { authority, fresh, type Principal, reject } from "../Authority.ts"
import { identify } from "../providers/Operations.ts"
import { adapters } from "../providers/Registry.ts"
import { bindings, connections, targets } from "../Schema.ts"
import { endpoints } from "../webhooks/Schema.ts"

type Account = typeof connections.$inferSelect

/**
 * Verifies the account's identity with its provider, then creates or reconnects its connection. A reconnect that
 * keeps every granted scope keeps its bindings; one that drops a scope deactivates them.
 *
 * @internal
 */
export const save = Effect.fnUntraced(function*(
  principal: Principal,
  account: {
    provider: Account["provider"]
    routes?: ReadonlyArray<Route> | null
    oauthClient?: string
    origin: string
    label: string
    token: { readonly access: string; readonly refresh?: string }
    expires: number | null
    scopes: ReadonlyArray<string>
  },
  reconnect?: string | null,
  revision?: number | null
) {
  yield* fresh(principal)

  const db = yield* Database
  const service = yield* Credentials

  if (reconnect && revision === undefined) {
    const [current] = yield* db.select({ revision: connections.revision }).from(connections)
      .where(owned(principal.owner, reconnect))

    if (!current) return yield* reject("Missing")

    revision = current.revision
  }

  const { subject } = yield* identify(account.provider, {
    oauth: account.expires !== null,
    origin: account.origin,
    token: Redacted.make(account.token.access)
  })

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const [old] = reconnect
      ? yield* tx.select().from(connections).where(owned(principal.owner, reconnect)).for("update")
      : []

    if (reconnect && !old) return yield* reject("Missing")

    // A key-hash subject changes with every key, so reconnecting such a provider rotates its key.
    const rotatesKey = account.provider !== "openapi" && adapters[account.provider].identity === "credential"

    if (
      old && (!rotatesKey && old.subject !== subject || old.origin !== account.origin ||
        old.provider !== account.provider)
    ) {
      return yield* reject("IdentityChanged")
    }

    if (old && revision !== undefined && old.revision !== revision) return yield* reject("Conflict")

    // One account has one connection. The lock covers concurrent first connects, which have no row to lock yet.
    // Imported APIs share one subject per origin, so their route check below applies instead.
    if (!old && account.provider !== "openapi") {
      yield* tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${
          ["account", principal.owner, account.provider, account.origin, subject].join(":")
        },0))`
      )
      const [existing] = yield* tx.select({ id: connections.id }).from(connections).where(and(
        eq(connections.owner, principal.owner),
        eq(connections.provider, account.provider),
        eq(connections.origin, account.origin),
        eq(connections.subject, subject),
        sql`${connections.state} <> 'disconnected'`
      ))

      if (existing) return yield* reject("Conflict")
    }

    if (account.routes) {
      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"openapi:" + principal.owner},0))`)
      const existing = yield* tx.select({ id: connections.id, routes: connections.routes }).from(connections).where(
        and(
          eq(connections.owner, principal.owner),
          eq(connections.provider, "openapi"),
          sql`${connections.state} <> 'disconnected'`
        )
      )
      const prefix = account.routes[0].id.split(".")[1]
      if (existing.some((r) => r.id !== reconnect && r.routes?.some((op) => op.id.split(".")[1] === prefix))) {
        return yield* reject("Conflict")
      }
    }
    const id = old?.id ?? randomUUID()
    const credential = yield* asPrincipal(
      service.store("integrations", id, Redacted.make(JSON.stringify(account.token)))
    )
    const values = {
      provider: account.provider,
      routes: account.routes?.map((route) => ({ ...route, format: 1 as const })) ?? null,
      oauthClient: account.oauthClient ?? null,
      subject,
      origin: account.origin,
      label: account.label,
      credential,
      scopes: [...account.scopes],
      state: "active",
      expires: account.expires,
      refreshUntil: null,
      revision: (old?.revision ?? 0) + 1,
      checked: now,
      health: account.routes ? "unchecked" : "healthy",
      cooldown: null,
      failures: 0,
      revocation: null
    } satisfies Partial<typeof connections.$inferInsert>

    if (old) {
      const kept = old.scopes.every((scope) => account.scopes.includes(scope))

      yield* tx.update(vault).set({ suspended: true }).where(eq(vault.id, old.credential))

      // The same account with every granted scope keeps its grants. Binding revisions stay, so pinned runs continue.
      if (kept) {
        yield* tx.update(bindings).set({ connectionRevision: values.revision }).where(eq(bindings.connection, id))
        yield* tx.update(targets).set({ revision: values.revision }).where(eq(targets.connection, id))
        yield* tx.update(endpoints).set({ connectionRevision: values.revision }).where(eq(endpoints.connection, id))
      } else {
        yield* tx.update(bindings).set({ active: false, revision: sql`${bindings.revision}+1` }).where(
          eq(bindings.connection, id)
        )
      }
    }

    const [stored] = old
      ? yield* tx.update(connections).set(values).where(eq(connections.id, id)).returning()
      : yield* tx.insert(connections).values({ ...values, id, owner: principal.owner }).returning()

    yield* publish(tx, {
      app: "system",
      id,
      name: old ? "connection.updated" : "connection.created",
      trace: principal.trace
    })

    return { ...summary(stored), createdAt: now, rotatedAt: null, credentialUsedAt: null }
  }))
})
