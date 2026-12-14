/**
 * Client delegation, owner controls and activity queries.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Tools from "@envoyos/agents/Tools"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { blocked } from "@envoyos/database/Capabilities"
import { Database } from "@envoyos/database/Database"
import { audit, denied } from "@envoyos/identity/Contract"
import { context, fresh, type Principal, reject } from "@envoyos/integrations/Authority"
import { resolve } from "@envoyos/integrations/Bindings"
import type { registration } from "@envoyos/protocol/Mcp"
import { and, desc, eq } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import * as Tables from "./Schema.ts"

const summary = (row: typeof Tables.clients.$inferSelect) => ({
  id: row.id,
  scopes: row.scopes,
  discovery: row.discovery,
  name: row.name,
  audience: row.audience,

  created: row.created,
  expires: row.expires,
  revoked: row.revoked
})

/**
 * Verifies each live delegation, then returns the new opaque token once.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const issue = Effect.fn("Mcp.issue")(
  function*(
    principal: Principal,
    audience: string,
    input: typeof registration.Type,
    nativeApps: ReadonlyArray<string> = []
  ) {
    yield* fresh(principal)

    const db = yield* Database
    const token = opaqueToken()
    const { grants, lifetime, ...details } = input
    const unique = new Set(grants.map((item) => item.binding + "." + item.operation))

    if (unique.size !== grants.length) return yield* reject("Invalid")
    const selected = new Set(input.scopes.map((scope) => scope.app))

    if (!selected.size || selected.size !== input.scopes.length || grants.some((g) => !selected.has(g.app))) {
      return yield* reject("Invalid")
    }

    for (const scope of input.scopes) {
      if (!principal.apps.includes(scope.app)) return yield* reject("Denied")
      if (
        scope.native
          ? !nativeApps.includes(scope.app)
          : !grants.some((g) => g.app === scope.app) || scope.tools !== undefined
      ) return yield* reject("Invalid")
    }

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const call = yield* context(tx, principal)

      if (yield* blocked(tx, "mcp", [...selected])) return yield* reject("Denied")

      for (const grant of grants) {
        const { binding } = yield* resolve(tx, principal, grant.app, grant.binding, grant.revision, grant.operation)

        if (binding.target !== grant.target) return yield* reject("Conflict")
      }

      const [row] = yield* tx.insert(Tables.clients).values({
        ...details,
        audience,
        owner: principal.owner,
        digest: sha256Base64Url(token),
        created: call.now,
        expires: call.now + lifetime * 1000,
        window: call.now
      }).returning()

      if (grants.length > 0) {
        yield* tx.insert(Tables.grants).values(grants.map((grant) => ({ ...grant, client: row.id })))
      }

      yield* audit(call, "mcp.issue", row.id)

      return { client: summary(row), token }
    }))
  }
)

/**
 * Revoking a token closes all of its sessions. Closing a session leaves the token valid.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = Effect.fn("Mcp.revoke")(function*(principal: Principal, id: string, kind: "client" | "session") {
  yield* fresh(principal)

  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const { clients, sessions } = Tables
    const [client] = yield* tx.select({ id: clients.id }).from(clients)
      .leftJoin(sessions, eq(clients.id, sessions.client))
      .where(and(eq(clients.owner, principal.owner), kind === "client" ? eq(clients.id, id) : eq(sessions.id, id)))
      .limit(1)

    if (!client) return yield* reject("Missing")

    if (kind === "client") {
      yield* tx.update(clients).set({ revoked: true }).where(eq(clients.id, id))
    }

    yield* tx.update(sessions).set({ closed: true }).where(
      kind === "client" ? eq(sessions.client, id) : eq(sessions.id, id)
    )
    yield* audit(yield* context(tx, principal), "mcp.revoke." + kind, id)

    return { id }
  }))
})

/**
 * Lists client metadata without credentials or token hashes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Mcp.list")(function*(owner: string) {
  const db = yield* Database
  const rows = yield* db.select().from(Tables.clients).where(eq(Tables.clients.owner, owner)).orderBy(
    desc(Tables.clients.created)
  )

  return rows.map(summary)
})

/**
 * Lists the latest 100 session management IDs, never transport session handles.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sessions = Effect.fn("Mcp.sessions")(function*(owner: string) {
  const db = yield* Database
  const { sessions, clients } = Tables
  const rows = yield* db.select({
    id: sessions.id,
    client: sessions.client,
    started: sessions.started,
    expires: sessions.expires,
    closed: sessions.closed
  })
    .from(sessions).innerJoin(clients, eq(clients.id, sessions.client))
    .where(eq(clients.owner, owner)).orderBy(desc(sessions.started)).limit(100)

  return rows
})

/**
 * Reads the latest 100 dispositions across the owner's clients.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Mcp.history")(function*(owner: string) {
  const db = yield* Database
  const { invocations, clients } = Tables
  const rows = yield* db.select({ activity: invocations }).from(invocations)
    .innerJoin(clients, eq(clients.id, invocations.client))
    .where(eq(clients.owner, owner)).orderBy(desc(invocations.started)).limit(100)

  return rows.map((row) => row.activity)
})

/**
 * Returns original delegations for auditing, including revoked clients.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const grants = Effect.fn("Mcp.grants")(function*(owner: string, id?: string) {
  const db = yield* Database
  const { grants, clients } = Tables
  const rows = yield* db.select({ grant: grants }).from(grants).innerJoin(clients, eq(clients.id, grants.client))
    .where(and(eq(clients.owner, owner), id ? eq(clients.id, id) : undefined))

  return rows.map((row) => row.grant)
})

/**
 * Shows only tools that can still be used with this client.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tools = Effect.fn("Mcp.tools")(function*(owner: string, apps: ReadonlyArray<string>, id: string) {
  const db = yield* Database
  const { clients } = Tables
  const [client] = yield* db.select().from(clients).where(and(eq(clients.id, id), eq(clients.owner, owner)))

  if (
    !client || client.revoked || client.expires <= (yield* Clock.currentTimeMillis) ||
    client.scopes.some((s) => !apps.includes(s.app))
  ) {
    return yield* denied
  }

  return yield* listTools({ owner, apps, trace: randomUUID(), fresh: false }, id)
})

/**
 * Resolve bindings against the app that owns each grant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const listTools = Effect.fn("Mcp.listTools")(function*(principal: Principal, id: string) {
  const rows = yield* grants(principal.owner, id)
  const results = yield* Effect.forEach(
    [...new Set(rows.map((row) => row.app))],
    Effect.fnUntraced(function*(app) {
      const entries = yield* Tools.list(principal, app, rows.filter((row) => row.app === app))
      return entries.map((entry) => ({ ...entry, app }))
    })
  )
  return results.flat()
})
