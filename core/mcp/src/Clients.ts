/**
 * Client delegation, owner controls and activity queries.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Tools from "@envoyos/agents/Tools"
import { active } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { blocked } from "@envoyos/database/Capabilities"
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { authority, fresh, type Principal, reject } from "@envoyos/integrations/Authority"
import { resolve } from "@envoyos/integrations/Bindings"
import { registered } from "@envoyos/integrations/providers/Operations"
import type { McpRegistration } from "@envoyos/protocol/Mcp"
import { Conflict, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { type OwnerId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, lt, or } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { catalogue } from "./Installed.ts"
import { callback, pending } from "./OAuth.ts"
import * as Tables from "./Schema.ts"

// An operation imported from an account's own API has no registered risk, so it counts as a change.
const changesSomething = (grant: { readonly operation: string }) => registered.get(grant.operation)?.risk !== "read"

const summary = (row: typeof Tables.clients.$inferSelect, granted: ReadonlyArray<{ readonly operation: string }>) => ({
  id: row.id,
  scopes: row.scopes,
  system: row.system,
  changes: row.changes,
  writes: row.scopes.some((scope) => scope.native === "write") || granted.some(changesSomething),
  discovery: row.discovery,
  name: row.name,
  clientId: row.clientId,
  lastUsed: row.lastUsed,
  audience: row.audience,
  created: row.created,
  expires: row.expires,
  revoked: row.revoked
})

/**
 * Approves a pending request and binds the single-use code to the selected revisions.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const approve = Effect.fn("Mcp.approve")(
  function*(
    principal: Principal,
    audience: string,
    input: typeof McpRegistration.Type
  ) {
    if (!principal.fresh) return yield* new FreshSignInRequired()

    const db = yield* Database
    const code = opaqueToken()
    const { grants, request, ...details } = input
    const unique = new Set(grants.map((item) => item.binding + "." + item.operation))

    if (unique.size !== grants.length) return yield* reject("Invalid")

    const selected = new Set(input.scopes.map((scope) => scope.app))

    if (
      !(selected.size || input.system.length) || selected.size !== input.scopes.length ||
      grants.some((g) => !selected.has(g.app))
    ) {
      return yield* reject("Invalid")
    }

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const consent = yield* pending(tx, audience, request, true)
      const entries = yield* catalogue(tx)
      const scopes = []

      for (const scope of input.scopes) {
        if (!principal.apps.includes(scope.app)) return yield* reject("Denied")

        const installed = Schema.is(Uuid)(scope.app)
          ? yield* asPrincipal(active(scope.app))
          : undefined

        if (installed && scope.revision !== undefined && installed.revision !== scope.revision) {
          return yield* reject("Conflict")
        }

        scopes.push(installed ? { ...scope, revision: installed.revision } : scope)

        const connected = grants.some((g) => g.app === scope.app)
        const tools = scope.tools ?? []
        const content = scope.content ?? []
        const available = entries.filter((t) => t.app === scope.app && t.revision === scope.revision)

        if (
          !connected && (scope.resources || scope.prompts || !(tools.length || content.length)) ||
          !!scope.native !== !!tools.length ||
          tools.some((name) =>
            !available.some((t) =>
              t.kind === "Tool" && t.name === name && (t.access === "read" || scope.native === "write")
            )
          ) ||
          content.some((name) => !available.some((t) => t.kind !== "Tool" && t.name === name)) ||
          !(tools.length || content.length) && scope.revision !== undefined
        ) return yield* reject("Invalid")
      }

      if (yield* blocked(tx, "mcp", [...selected])) return yield* reject("Denied")

      for (const grant of grants) {
        const { binding } = yield* resolve(tx, principal, grant.app, grant.binding, grant.revision, grant.operation)

        if (binding.target !== grant.target) return yield* reject("Conflict")
      }

      const [row] = yield* tx.insert(Tables.clients).values({
        ...details,
        scopes,
        audience,
        owner: principal.owner,
        name: consent.name,
        clientId: consent.clientId,
        redirect: consent.redirect,
        challenge: consent.challenge,
        code: sha256Base64Url(code),
        created: now,
        expires: now + 60000,
        window: now
      }).returning()

      if (grants.length > 0) {
        yield* tx.insert(Tables.grants).values(grants.map((grant) => ({ ...grant, client: row.id })))
      }

      yield* asPrincipal(audit("mcp.approve", row.id))

      return callback(consent, code)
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
    yield* authority(tx, principal, yield* Clock.currentTimeMillis)(audit("mcp.revoke." + kind, id))

    return { id }
  }))
})

/**
 * Lets a client make changes on its own, or makes it ask the owner again. It applies to the client's next call.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const setChanges = Effect.fn("Mcp.setChanges")(
  function*(principal: Principal, id: string, changes: typeof McpRegistration.Type["changes"]) {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const { clients } = Tables
      const now = yield* Clock.currentTimeMillis
      const [client] = yield* tx.select().from(clients)
        .where(and(eq(clients.id, id), eq(clients.owner, principal.owner))).for("update")

      if (!client) return yield* reject("Missing")
      if (client.revoked || client.expires <= now) return yield* reject("Conflict")

      yield* tx.update(clients).set({ changes }).where(eq(clients.id, id))
      yield* authority(tx, principal, now)(audit("mcp.changes." + changes, id))

      return { id }
    }))
  }
)

/**
 * Lists client metadata without credentials or token hashes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Mcp.list")(function*(owner: OwnerId) {
  const db = yield* Database
  const rows = yield* db.select().from(Tables.clients).where(eq(Tables.clients.owner, owner)).orderBy(
    desc(Tables.clients.created)
  )

  const granted = yield* grants(owner)

  return rows.map((row) => summary(row, granted.filter((grant) => grant.client === row.id)))
})

const pageSize = 100

// Rows strictly older than the cursor row, newest first by start time and then by id.
const olderThan = (
  table: typeof Tables.sessions | typeof Tables.invocations,
  cursor: { readonly id: string; readonly started: number } | undefined
) =>
  cursor
    ? or(lt(table.started, cursor.started), and(eq(table.started, cursor.started), lt(table.id, cursor.id)))
    : undefined

const page = <A extends { readonly id: string }>(rows: ReadonlyArray<A>) => {
  const items = rows.slice(0, pageSize)

  return { items, next: rows.length > pageSize ? items[items.length - 1]!.id : null }
}

/**
 * Lists up to 100 session management IDs older than `before`, newest first, never transport session handles. A
 * cursor that is not one of the owner's sessions fails with `Missing`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sessions = Effect.fn("Mcp.sessions")(function*(owner: OwnerId, before?: string) {
  const db = yield* Database
  const { sessions, clients } = Tables
  const [cursor] = before
    ? yield* db.select({ id: sessions.id, started: sessions.started }).from(sessions)
      .innerJoin(clients, eq(clients.id, sessions.client))
      .where(and(eq(clients.owner, owner), eq(sessions.id, before)))
    : []

  if (before && !cursor) return yield* reject("Missing")

  const rows = yield* db.select({
    id: sessions.id,
    client: sessions.client,
    started: sessions.started,
    expires: sessions.expires,
    closed: sessions.closed
  })
    .from(sessions).innerJoin(clients, eq(clients.id, sessions.client))
    .where(and(eq(clients.owner, owner), olderThan(sessions, cursor)))
    .orderBy(desc(sessions.started), desc(sessions.id)).limit(pageSize + 1)

  return page(rows)
})

/**
 * Reads up to 100 dispositions older than `before` across the owner's clients, newest first. A cursor that is not
 * one of the owner's invocations fails with `Missing`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Mcp.history")(function*(owner: OwnerId, before?: string) {
  const db = yield* Database
  const { invocations, clients } = Tables
  const [cursor] = before
    ? yield* db.select({ id: invocations.id, started: invocations.started }).from(invocations)
      .innerJoin(clients, eq(clients.id, invocations.client))
      .where(and(eq(clients.owner, owner), eq(invocations.id, before)))
    : []

  if (before && !cursor) return yield* reject("Missing")

  const rows = yield* db.select({ activity: invocations }).from(invocations)
    .innerJoin(clients, eq(clients.id, invocations.client))
    .where(and(eq(clients.owner, owner), olderThan(invocations, cursor)))
    .orderBy(desc(invocations.started), desc(invocations.id)).limit(pageSize + 1)

  return page(rows.map((row) => row.activity))
})

/**
 * Returns original delegations for auditing, including revoked clients.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const grants = Effect.fn("Mcp.grants")(function*(owner: OwnerId, id?: string) {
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
export const tools = Effect.fn("Mcp.tools")(function*(owner: OwnerId, apps: ReadonlyArray<string>, id: string) {
  const db = yield* Database
  const { clients } = Tables
  const [client] = yield* db.select().from(clients).where(and(eq(clients.id, id), eq(clients.owner, owner)))

  if (!client || client.scopes.some((s) => !apps.includes(s.app))) return yield* new Missing()
  if (client.revoked || client.expires <= (yield* Clock.currentTimeMillis)) return yield* new Conflict()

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
  // An app the client's current scopes dropped keeps its stored grants, but none of them are listed.
  const rows = (yield* grants(principal.owner, id)).filter((row) => principal.apps.includes(row.app))
  const results = yield* Effect.forEach(
    [...new Set(rows.map((row) => row.app))],
    Effect.fnUntraced(function*(app) {
      const entries = yield* Tools.list(principal, app, rows.filter((row) => row.app === app))

      return entries.map((entry) => ({ ...entry, app }))
    })
  )

  return results.flat()
})
