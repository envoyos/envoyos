/**
 * Account lifecycle. Provider identities and credential references never come from app inputs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { audit } from "@envoyos/identity/Contract"
import { Credentials, lastUsedAt } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import type { posthog, rename, tokenConnection } from "@envoyos/protocol/Integrations"
import { oauthProvider } from "@envoyos/protocol/Integrations"
import type { importApi } from "@envoyos/protocol/OpenApi"
import { selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { credential, owned, read, summary } from "./Access.ts"
import { authority, fresh, type Principal, reject } from "./Authority.ts"
import { allowedOperations } from "./Policy.ts"
import * as ApiAuthorization from "./providers/ApiAuthorization.ts"
import * as ApiClients from "./providers/ApiClients.ts"
import * as OAuth from "./providers/OAuth.ts"
import { discover, identify } from "./providers/Operations.ts"
import { adapters, tokenProviders } from "./providers/Registry.ts"
import { bindings, connections, targets } from "./Schema.ts"
import { endpoints } from "./webhooks/Schema.ts"

export { credential } from "./Access.ts"

type Account = typeof connections.$inferSelect

const save = Effect.fnUntraced(function*(
  principal: Principal,
  account: {
    provider: Account["provider"]
    routes?: Account["routes"]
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
      routes: account.routes ?? null,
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

/**
 * Imports only selected operations and seals one dedicated credential for this host.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const importOpenApi = Effect.fn("Accounts.importOpenApi")(
  function*(principal: Principal, input: typeof importApi.Type) {
    yield* fresh(principal)
    const { origin, routes } = yield* Effect.fromResult(selectRoutes(input)).pipe(
      Effect.mapError(() => reject("Invalid"))
    )
    const saved = yield* save(principal, {
      provider: "openapi",
      origin,
      routes,
      label: input.label,
      expires: null,
      scopes: [],
      token: { access: input.key ? Redacted.value(input.key) : randomUUID() }
    })
    return { id: saved.id }
  }
)

/** @internal */
export const finishImport = Effect.fn("Accounts.finishImport")(
  function*(...args: Parameters<typeof ApiAuthorization.finish>) {
    const { principal, account, flow } = yield* ApiAuthorization.finish(...args)
    return yield* save(principal, account, flow.reconnect, flow.revision)
  }
)

/**
 * Finalizes a one-use authorization for the owner the stored flow names. A reconnect cannot replace a different
 * provider identity.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connectOAuth = Effect.fn("Accounts.oauth")(
  function*(
    scope: Pick<Principal, "apps" | "trace">,
    callback: string,
    state: string,
    code?: string,
    provider: typeof oauthProvider.Type = "google"
  ) {
    const { flow, token, expires, scopes } = yield* OAuth.finish(callback, state, code, provider)

    // The owner verified recently when the flow started, and the one-use state expires after five minutes.
    return yield* save(
      { ...scope, owner: flow.owner, fresh: true },
      {
        provider,
        origin: adapters[provider].origin,
        label: flow.label,
        token,
        expires,
        scopes
      },
      flow.reconnect,
      flow.revision
    )
  }
)

/**
 * Grants a revocable local workspace identity without accepting a caller-supplied token.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workspace = (principal: Principal) => save(principal, {
  provider: "workspace",
  origin: adapters.workspace.origin,
  label: "EnvoyOS",
  token: { access: randomUUID() },
  expires: null,
  scopes: []
})

/**
 * Verifies a token against the adapter's approved origin before sealing it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connectToken = (principal: Principal, request: typeof tokenConnection.Type | typeof posthog.Type) =>
  save(principal, {
    provider: "provider" in request ? request.provider : "posthog",
    origin: "provider" in request ? tokenProviders[request.provider].origin : request.origin,
    label: request.label,
    token: { access: Redacted.value(request.key) },
    expires: null,
    scopes: []
  }, request.reconnect)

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

/**
 * Refreshes one page of provider-owned target IDs. Bindings require the same account revision.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discoverTargets = Effect.fn("Accounts.discover")(
  function*(principal: Principal, id: string, kind: string, cursor?: string) {
    const db = yield* Database
    const access = yield* credential(principal, id)
    const page = yield* discover(
      access.account.provider,
      { ...access, oauth: access.account.expires !== null },
      kind,
      cursor
    )
    const items = page.targets.map((item) => ({
      id: item.id,
      kind: item.kind,
      label: item.label,
      appAuthorized: "appAuthorized" in item && item.appAuthorized === true
    }))

    yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(connections).where(owned(principal.owner, id)).for("share")

      if (!row) return yield* reject("Missing")
      if (row.state !== "active" || row.revision !== access.account.revision) return yield* reject("Conflict")

      for (const item of items) {
        const metadata = {
          label: item.label,
          revision: row.revision,
          appAuthorized: item.appAuthorized
        }

        yield* tx.insert(targets).values({
          connection: id,
          kind: item.kind,
          target: item.id,
          ...metadata
        })
          .onConflictDoUpdate({
            target: [targets.connection, targets.kind, targets.target],
            set: metadata
          })
      }
    }))

    return {
      next: page.next,
      targets: items.map(({ appAuthorized, ...item }) => ({
        ...item,
        ...((access.account.provider === "google" || access.account.provider === "openapi") && {
          allowedOperations: allowedOperations(access.account, item.kind, appAuthorized)
        })
      }))
    }
  }
)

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
