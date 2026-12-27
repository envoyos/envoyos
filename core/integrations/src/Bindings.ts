/**
 * Environment-specific account slots with per-operation grants.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { audit } from "@envoyos/identity/Contract"
import { vault } from "@envoyos/identity/Schema"
import type { Bind } from "@envoyos/protocol/Integrations"
import type { BindingId } from "@envoyos/sdk/Identifiers"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { authority, deployment, fresh, type Principal, reject } from "./Authority.ts"
import { addressed, allowedOperations, authorized, available } from "./Policy.ts"
import { bindings, connections, grants, targets } from "./Schema.ts"
import { authorizeSlot } from "./Setup.ts"

const currentInstallation = sql<
  boolean
>`(${bindings.installationRevision} IS NULL OR EXISTS (SELECT 1 FROM ${installations} WHERE ${installations.id}::text = ${bindings.app} AND ${installations.revision} = ${bindings.installationRevision}))`

/**
 * Only previously discovered targets may be selected. Replacements invalidate every old grant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const assign = Effect.fn("Bindings.assign")(function*(principal: Principal, input: typeof Bind.Type) {
  yield* fresh(principal)

  const db = yield* Database
  const { owner, apps } = principal
  const { app, slot, environment, kind, target, connection } = input
  const names = [...new Set(input.operations)]
  const policy = input.policy ?? {}

  if (policy.expiresAt !== undefined && policy.expiresAt <= (yield* Clock.currentTimeMillis)) {
    return yield* reject("Invalid")
  }
  if (policy.destinations && names.some((operation) => !addressed.has(operation))) {
    return yield* reject("UnsupportedScope")
  }

  if (!apps.includes(app) || environment !== (yield* deployment) || !names.length) return yield* reject("Denied")

  return yield* db.transaction((tx) => Effect.gen(function*() {
    if (!(yield* authorized(tx, app, apps, "connections.execute"))) return yield* reject("Denied")

    const [account] = yield* tx.select().from(connections).where(
      and(eq(connections.id, connection), eq(connections.owner, owner))
    ).for("share")

    if (!account || account.state !== "active") return yield* reject("Denied")

    const [selected] = yield* tx.select().from(targets).where(and(
      eq(targets.connection, connection),
      eq(targets.revision, account.revision),
      eq(targets.target, target),
      eq(targets.kind, kind)
    ))

    if (!selected) return yield* reject("Missing")
    if (names.some((name) => !available(account, kind, name, selected.appAuthorized))) {
      return yield* reject("UnsupportedScope")
    }

    yield* tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${JSON.stringify([owner, app, environment, slot])},0))`
    )

    const [old] = yield* tx.select().from(bindings).where(and(
      eq(bindings.owner, owner),
      eq(bindings.app, app),
      eq(bindings.environment, environment),
      eq(bindings.slot, slot)
    )).for("update")

    if (old?.revision !== input.revision) return yield* reject("Conflict")

    const values = {
      owner,
      app,
      slot,
      environment,
      kind,
      target,
      connection,
      installationRevision: yield* authorizeSlot(tx, principal, input, account.provider),
      connectionRevision: account.revision,
      policy,
      active: true,
      revision: (old?.revision ?? 0) + 1
    }

    const [row] = old ?
      yield* tx.update(bindings).set(values).where(eq(bindings.id, old.id)).returning()
      : yield* tx.insert(bindings).values(values).returning()

    if (old) yield* tx.delete(grants).where(eq(grants.binding, old.id))

    yield* tx.insert(grants).values(
      names.map((operation) => ({ binding: row.id, principal: owner, operation, revision: row.revision }))
    )
    yield* authority(tx, principal, yield* Clock.currentTimeMillis)(audit("integration.bind", row.id))
    yield* publish(tx, { name: "binding.changed", id: row.id, app, trace: principal.trace })

    return row
  }))
})

/**
 * Checks account, vault, target, environment and operation before each dispatch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resolve = Effect.fnUntraced(
  function*(tx: Transaction, principal: Principal, app: string, id: BindingId, revision: number, operation: string) {
    if (!principal.apps.includes(app) || !(yield* authorized(tx, app, principal.apps, "connections.execute"))) {
      return yield* reject("Denied")
    }

    const environment = yield* deployment
    const [match] = yield* tx.select({ binding: bindings, account: connections, appAuthorized: targets.appAuthorized })
      .from(bindings)
      .innerJoin(
        connections,
        and(eq(connections.id, bindings.connection), eq(connections.revision, bindings.connectionRevision))
      )
      .innerJoin(
        vault,
        and(eq(vault.id, connections.credential), eq(vault.owner, principal.owner), eq(vault.suspended, false))
      )
      .innerJoin(
        targets,
        and(
          eq(targets.connection, connections.id),
          eq(targets.revision, connections.revision),
          eq(targets.kind, bindings.kind),
          eq(targets.target, bindings.target)
        )
      )
      .innerJoin(
        grants,
        and(
          eq(grants.binding, bindings.id),
          eq(grants.principal, principal.owner),
          eq(grants.operation, operation),
          eq(grants.active, true)
        )
      )
      .where(
        and(
          eq(bindings.id, id),
          eq(bindings.app, app),
          eq(bindings.owner, principal.owner),
          currentInstallation,
          eq(bindings.active, true),
          eq(bindings.revision, revision),
          eq(bindings.environment, environment),
          eq(connections.owner, principal.owner),
          eq(connections.state, "active")
        )
      ).for("share")

    if (!match) return yield* reject("Denied")

    const { expiresAt } = match.binding.policy
    if (expiresAt !== undefined && expiresAt <= (yield* Clock.currentTimeMillis)) return yield* reject("Denied")

    const selected = available(match.account, match.binding.kind, operation, match.appAuthorized)

    if (!selected) return yield* reject("UnsupportedScope")

    return { account: match.account, binding: match.binding, operation: selected }
  }
)

/**
 * Maps an application slot to its active permissions without exposing credentials.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Bindings.list")(
  function*(principal: Principal, app?: string, transaction?: Transaction) {
    const db = transaction ?? (yield* Database)
    const environment = yield* deployment

    if (app && !principal.apps.includes(app)) return yield* reject("Denied")

    const now = yield* Clock.currentTimeMillis
    const rows = yield* db.select({
      current: currentInstallation,
      bindings,
      connections,
      suspended: vault.suspended,
      appAuthorized: targets.appAuthorized,
      targetLabel: targets.label
    }).from(bindings).innerJoin(
      connections,
      eq(bindings.connection, connections.id)
    )
      .innerJoin(vault, and(eq(vault.id, connections.credential), eq(vault.owner, principal.owner)))
      .leftJoin(
        targets,
        and(
          eq(targets.connection, connections.id),
          eq(targets.revision, connections.revision),
          eq(targets.kind, bindings.kind),
          eq(targets.target, bindings.target)
        )
      )
      .where(
        and(
          eq(bindings.owner, principal.owner),
          eq(bindings.environment, environment),
          app ? eq(bindings.app, app) : undefined
        )
      )
    const permissions = yield* db.select().from(grants).where(
      and(eq(grants.principal, principal.owner), eq(grants.active, true))
    )

    return rows.flatMap(({ bindings: row, connections: account, suspended, appAuthorized, targetLabel, current }) => {
      const names = permissions.filter((grant) =>
        grant.binding === row.id && appAuthorized !== null &&
        available(account, row.kind, grant.operation, appAuthorized)
      ).map((grant) => grant.operation)
      const active = current && names.length > 0 && principal.apps.includes(row.app) && !suspended && row.active &&
        account.state === "active" &&
        row.connectionRevision === account.revision &&
        (row.policy.expiresAt === undefined || row.policy.expiresAt > now)

      if (app && !active) return []

      return [{
        ...row,
        active,
        provider: account.provider,
        targetLabel,
        operations: active ? names : [],
        ...(!app && account.provider === "google" && {
          allowedOperations: appAuthorized === null ? [] : allowedOperations(account, row.kind, appAuthorized)
        })
      }]
    })
  }
)

/**
 * Revokes an entire slot or an individual grant. Stale approvals cannot survive either edit.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = Effect.fn("Bindings.revoke")(
  function*(principal: Principal, id: BindingId, revision: number, operation?: string) {
    yield* fresh(principal)

    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.update(bindings).set({ revision: revision + 1, active: Boolean(operation) }).where(and(
        eq(bindings.owner, principal.owner),
        eq(bindings.id, id),
        eq(bindings.revision, revision),
        eq(bindings.active, true)
      )).returning()

      if (!row) return yield* reject("Conflict")

      const removed = yield* tx.update(grants).set({ active: false, revision: revision + 1 }).where(and(
        eq(grants.binding, id),
        eq(grants.active, true),
        operation ? eq(grants.operation, operation) : undefined
      )).returning()

      if (operation && !removed.length) return yield* reject("Missing")

      yield* authority(tx, principal, yield* Clock.currentTimeMillis)(audit("integration.revoke", id))
      yield* publish(tx, { name: "binding.changed", id, app: row.app, trace: principal.trace })

      return row
    }))
  }
)
