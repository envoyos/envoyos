/**
 * Account lifecycle. Provider identities and credential references never come from app inputs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { audit } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import type { posthog, rename, tokenConnection } from "@envoyos/protocol/Integrations"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { context, fresh, type Principal, reject } from "./Authority.ts"
import * as OAuth from "./providers/google/OAuth.ts"
import { discover, identify } from "./providers/Operations.ts"
import { adapters, tokenProviders } from "./providers/Registry.ts"
import { bindings, connections, targets } from "./Schema.ts"

type Account = typeof connections.$inferSelect

const tokens = Schema.fromJsonString(
  Schema.Struct({ access: Schema.NonEmptyString, refresh: Schema.optionalKey(Schema.NonEmptyString) })
)

const summary = ({ credential: _, ...account }: Account) => account

const owned = (owner: string, id: string) => and(eq(connections.owner, owner), eq(connections.id, id))

const read = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, row: Account) {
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

const save = Effect.fnUntraced(function*(
  principal: Principal,
  account: {
    provider: Account["provider"]
    origin: string
    label: string
    token: typeof tokens.Type
    expires: number | null
    scopes: ReadonlyArray<string>
  },
  reconnect?: string | null,
  revision?: number | null
) {
  yield* fresh(principal)

  const db = yield* Database
  const service = yield* Credentials
  const { subject } = yield* identify(account.provider, {
    origin: account.origin,
    token: Redacted.make(account.token.access)
  })

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const call = yield* context(tx, principal)
    const [old] = reconnect
      ? yield* tx.select().from(connections).where(owned(principal.owner, reconnect)).for("update")
      : []

    if (reconnect && !old) return yield* reject("Missing")
    if (old && (old.subject !== subject || old.origin !== account.origin || old.provider !== account.provider)) {
      return yield* reject("IdentityChanged")
    }

    if (old && revision !== undefined && old.revision !== revision) return yield* reject("Conflict")

    const id = old?.id ?? randomUUID()
    const credential = yield* service.store(call, "integrations", id, Redacted.make(JSON.stringify(account.token)))
    const values = {
      provider: account.provider,
      subject,
      origin: account.origin,
      label: account.label,
      credential,
      scopes: [...account.scopes],
      state: "active",
      expires: account.expires,
      revision: (old?.revision ?? 0) + 1,
      checked: call.now,
      health: "healthy",
      cooldown: null,
      failures: 0,
      revocation: null
    }

    if (old) {
      yield* tx.update(vault).set({ suspended: true }).where(eq(vault.id, old.credential))
      yield* tx.update(bindings).set({ active: false, revision: sql`${bindings.revision}+1` }).where(
        eq(bindings.connection, id)
      )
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

    return summary(stored)
  }))
})

/**
 * Finalizes a one-use authorization. A reconnect cannot replace another Google subject.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connectGoogle = Effect.fn("Accounts.google")(
  function*(principal: Principal, session: string, callback: string, state: string, code?: string) {
    const { flow, token, expires, scopes } = yield* OAuth.finish(principal, session, callback, state, code)

    return yield* save(
      principal,
      {
        provider: "google",
        origin: adapters.google.origin,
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
  label: "Personal OS",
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
export const list = Effect.fn("Accounts.list")(function*(owner: string, id?: string) {
  const db = yield* Database
  const rows = yield* db.select().from(connections).where(id ? owned(owner, id) : eq(connections.owner, owner))

  return rows.map(summary)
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
 * Serializes token rotation under the connection lock. Rotating a token never broadens a grant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const credential = Effect.fn("Accounts.credential")(
  function*(principal: Principal, id: string, revision?: number) {
    const db = yield* Database

    const result = yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(connections).where(owned(principal.owner, id)).for("update")
      const now = yield* Clock.currentTimeMillis

      if (!row || row.state !== "active" || revision !== undefined && row.revision !== revision) {
        return yield* reject("Denied")
      }

      if ((row.cooldown ?? 0) > now) return yield* reject("Limited")

      const token = yield* read(tx, principal, row)
      const origin = row.origin

      if (row.expires === null || row.expires > now + 60000) {
        return { account: summary(row), origin, token: Redacted.make(token.access) }
      }

      const rotated = token.refresh ?
        yield* OAuth.refresh(token.refresh).pipe(Effect.catchIf(
          (error) => error._tag === "IntegrationError" && error.reason === "Reauthorize",
          () => Effect.succeed(null)
        )) :
        null

      if (!rotated || rotated.scopes && row.scopes.some((scope) => !rotated.scopes?.includes(scope))) {
        yield* tx.update(connections).set({ state: "reauthorize", health: "consent", revision: row.revision + 1 })
          .where(eq(connections.id, id))
        yield* publish(tx, { app: "system", name: "connection.health", id })

        return null
      }

      const service = yield* Credentials
      const call = yield* context(tx, principal)
      const updated = Redacted.make(JSON.stringify({ access: rotated.access, refresh: rotated.refresh }))

      yield* service.replace(call, row.credential, "integrations", row.id, updated)
      yield* tx.update(connections).set({ expires: rotated.expires }).where(eq(connections.id, id))

      return { account: summary(row), origin, token: Redacted.make(rotated.access) }
    }))

    if (!result) {
      return yield* reject("Reauthorize")
    }

    return result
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
    const page = yield* discover(access.account.provider, access, kind, cursor)

    yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(connections).where(owned(principal.owner, id)).for("share")

      if (row.state !== "active" || row.revision !== access.account.revision) return yield* reject("Conflict")

      for (const item of page.targets) {
        yield* tx.insert(targets).values({
          connection: id,
          kind: item.kind,
          target: item.id,
          label: item.label,
          revision: row.revision
        })
          .onConflictDoUpdate({
            target: [targets.connection, targets.kind, targets.target],
            set: { label: item.label, revision: row.revision }
          })
      }
    }))

    return page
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

    const remote = row.provider === "google" ? yield* read(tx, principal, row).pipe(Effect.option) : undefined
    const call = yield* context(tx, principal)

    yield* tx.update(vault).set({ suspended: true }).where(eq(vault.id, row.credential))
    yield* tx.update(bindings).set({ active: false, revision: sql`${bindings.revision}+1` }).where(
      eq(bindings.connection, id)
    )
    yield* tx.update(connections).set({
      state: "disconnected",
      revision: row.revision + 1,
      revocation: remote ? "pending" : "manual"
    }).where(eq(connections.id, id))

    yield* audit(call, "connection.disconnect", id)
    yield* publish(tx, { app: "system", id, name: "connection.disconnected", trace: principal.trace })

    return { remote, revision: row.revision + 1 }
  }))

  if (change?.remote) {
    const remote = change.remote
    const revoked = remote._tag === "Some" &&
      (yield* OAuth.revoke(remote.value.refresh ?? remote.value.access).pipe(Effect.isSuccess))

    yield* db.update(connections).set({ revocation: revoked ? "confirmed" : "unverified" }).where(
      and(owned(principal.owner, id), eq(connections.revision, change.revision))
    )
  }

  return (yield* list(principal.owner, id))[0]
})
