/**
 * Owner access lists and audit history. Each list resolves its cursor and reads its page in one snapshot.
 * @stability unstable
 * @since 0.0.1
 */
import { accessPageSize } from "@envoyos/api/Access"
import { installations } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
import { devices, guests, invitations } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { events, families, vault } from "@envoyos/identity/Schema"
import { currentSession } from "@envoyos/identity/SessionActivity"
import type { Scope } from "@envoyos/sdk/Devices"
import { Forbidden, Invalid } from "@envoyos/sdk/Errors"
import { shares } from "@envoyos/sharing/Schema"
import { and, desc, eq, gt, inArray, type SQL, sql, type SQLWrapper } from "drizzle-orm"
import type { PgTable } from "drizzle-orm/pg-core"
import { Effect } from "effect"

import { credentialFields } from "../identity/CredentialInventory.ts"

// Show the original grant scope in inventory and audit without exposing
// link secrets, stored previews, comments or the full document fingerprint.
const shareTerms = {
  audience: shares.audience,
  guest: shares.guestId,
  resource: shares.resourceType,
  resourceName: shares.resourceName,
  resourceId: shares.resourceId,
  actions: shares.actions,
  live: shares.live,
  publishedRevision: sql<string | null>`left(${shares.revision}, 12)`,
  indexed: shares.indexPublic,
  passphraseRequired: shares.passphraseRequired,
  limit: shares.limit,
  maxFiles: sql<number | null>`case when ${shares.resourceType} = 'drop' then ${shares.maxFiles} end`,
  maxBytes: sql<number | null>`case when ${shares.resourceType} = 'drop' then ${shares.maxBytes} end`.mapWith(Number)
}

const ownerScope = Effect.gen(function*() {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now, apps } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()

  return { tx, owner: actor.id, now, apps }
})

// Order by time then id, newest first, and start after the `before` row. Read one extra row to learn whether a
// next page exists. A cursor that names no row in scope is refused rather than read as an empty page.
const page = Effect.fnUntraced(
  function*(table: PgTable & { id: SQLWrapper }, time: SQLWrapper, before: string | undefined, scope?: SQL) {
    const order = [desc(time), desc(table.id)]
    const limit = accessPageSize + 1
    if (!before) return { where: scope, order, limit }

    const tx = yield* CurrentTransaction
    const named = and(scope, eq(table.id, before))
    const [known] = yield* tx.select({ found: sql<number>`1` }).from(table).where(named)
    if (!known) return yield* new Invalid({ field: "before" })

    const cursor = sql`(${time}, ${table.id}) < (select ${time}, ${table.id} from ${table} where ${named})`
    return { where: and(scope, cursor), order, limit }
  }
)

function toPage<Row extends { readonly id: string }>(rows: ReadonlyArray<Row>) {
  const items = rows.slice(0, accessPageSize)

  return { items, next: rows.length > accessPageSize ? items.at(-1)!.id : null }
}

/**
 * The owner's live sessions, last used first. `token` is the request's own app session, which marks its row.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accessSessions = Effect.fn("Access.sessions")(function*(before: string | undefined, token?: string) {
  const { tx, owner, now } = yield* ownerScope
  const current = yield* currentSession(token)
  // A session that has not opened Home or Console yet was last used when it signed in.
  const lastUse = sql<number>`coalesce(${families.used}, ${families.verified})`.mapWith(Number)
  const { where, order, limit } = yield* page(
    families,
    lastUse,
    before,
    and(eq(families.subject, owner), gt(families.expires, now))
  )

  const rows = yield* tx.select({
    id: families.id,
    browser: families.browser,
    verified: families.verified,
    lastUse,
    expires: families.expires
  }).from(families).where(where).orderBy(...order).limit(limit)

  return toPage(rows.map((row) => ({ ...row, current: row.id === current })))
})

/**
 * The owner's paired clients, newest pairing first.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accessDevices = Effect.fn("Access.devices")(function*(before: string | undefined) {
  const { tx, owner } = yield* ownerScope
  const { where, order, limit } = yield* page(devices, devices.pairUntil, before, eq(devices.owner, owner))

  const rows = yield* tx.select({
    id: devices.id,
    name: devices.label,
    kind: devices.kind,
    app: devices.app,
    actions: devices.actions,
    held: devices.scopes,
    // The labels of the release the app runs now. A scope a later release dropped no longer counts.
    declared: sql<ReadonlyArray<typeof Scope.Type> | null>`${installations.release}->'manifest'->'devices'->'scopes'`,
    expires: devices.expires,
    lastUse: devices.lastUse,
    revoked: devices.revoked
  }).from(devices).leftJoin(installations, eq(installations.id, devices.installation)).where(where).orderBy(
    ...order
  ).limit(limit)

  return toPage(rows.map(({ held, declared, ...row }) => ({
    ...row,
    scopes: (declared ?? []).filter((scope) => held.includes(scope.name))
  })))
})

/**
 * The owner's guest invitations, newest first.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accessGuests = Effect.fn("Access.guests")(function*(before: string | undefined) {
  const { tx, owner, apps } = yield* ownerScope
  const { where, order, limit } = yield* page(
    invitations,
    sql`coalesce(${invitations.createdAt}, 0)`,
    before,
    eq(invitations.owner, owner)
  )

  return toPage(
    yield* tx.select({
      id: invitations.id,
      name: invitations.label,
      app: sql<string>`coalesce(${installations.slug}, ${invitations.app})`,
      // Demo invitations target a registered app. Installed-app invitations hold the installation ID.
      demo: sql<boolean>`${inArray(invitations.app, [...apps])}`,
      role: invitations.role,
      workspace: invitations.workspace,
      actions: invitations.actions,
      revision: invitations.revision,
      redeemUntil: invitations.redeemUntil,
      createdAt: invitations.createdAt,
      guest: invitations.guestId,
      expires: invitations.expires,
      confirmed: invitations.confirmed,
      revoked: invitations.revoked
    })
      .from(invitations).leftJoin(installations, sql`${installations.id}::text = ${invitations.app}`).where(where)
      .orderBy(...order).limit(limit)
  )
})

/**
 * The owner's saved credentials, newest first. Encrypted values are never selected.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accessCredentials = Effect.fn("Access.credentials")(function*(before: string | undefined) {
  const { tx, owner } = yield* ownerScope
  const { where, order, limit } = yield* page(
    vault,
    sql`coalesce(${vault.createdAt}, 0)`,
    before,
    eq(vault.owner, owner)
  )

  return toPage(yield* tx.select(credentialFields).from(vault).where(where).orderBy(...order).limit(limit))
})

/**
 * Share grants, newest first, with their state now.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accessShares = Effect.fn("Access.shares")(function*(before: string | undefined) {
  const { tx, now, apps } = yield* ownerScope
  const { where, order, limit } = yield* page(shares, sql`coalesce(${shares.createdAt}, 0)`, before)

  const grants = yield* tx.select({
    id: shares.id,
    ...shareTerms,
    app: shares.app,
    slug: installations.slug,
    installationRevision: shares.installationRevision,
    createdAt: shares.createdAt,
    uses: shares.uses,
    expires: shares.expiresAt,
    revoked: shares.revokedAt,
    unavailable: sql<boolean>`
      (${shares.guestId} is not null and ${guests.disabled} is distinct from false)
      or (${shares.installationRevision} is not null and (
        ${installations.revision} is distinct from ${shares.installationRevision}
        or ${installations.status} <> 'active' or not ${installations.healthy}
        or ${installations.restoring} is not null or ${installations.credential} is null
        or not (${installations.grants} ? (case when ${shares.resourceType} = 'document'
          then 'sharing.documents' else 'storage.objects.share' end))
      ))`
  })
    .from(shares)
    .leftJoin(installations, sql`${installations.id}::text = ${shares.app}`)
    .leftJoin(guests, eq(guests.id, shares.guestId))
    .where(where).orderBy(...order).limit(limit)

  return toPage(grants.map(({ unavailable, slug, ...grant }) => {
    const app = slug ?? grant.app
    const name = (grant.resourceName ?? grant.resource) + " (" + grant.resourceId.slice(0, 8) + ")"
    const row = { ...grant, app, name }

    if (grant.revoked !== null) return { ...row, status: "Revoked" as const }
    if (grant.expires <= now) return { ...row, status: "Expired" as const }
    if (unavailable || (grant.installationRevision === null && !apps.includes(grant.app))) {
      return { ...row, status: "Unavailable" as const }
    }
    if (grant.limit !== null && grant.uses >= grant.limit) return { ...row, status: "Limit reached" as const }

    return { ...row, status: "Active" as const }
  }))
})

/**
 * Identity audit records, newest first. Share records carry the share's terms.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const accessAudit = Effect.fn("Access.audit")(function*(before: string | undefined) {
  const { tx } = yield* ownerScope
  const { where, order, limit } = yield* page(events, events.at, before)

  const records = yield* tx.select({
    id: events.id,
    action: events.action,
    decision: events.decision,
    at: events.at,
    trace: events.trace,
    actor: events.actor,
    target: events.target,
    grant: { ...shareTerms, applicationId: shares.app, grantExpires: shares.expiresAt }
  }).from(events)
    .leftJoin(shares, sql`${events.action} like 'share.%' and ${events.target} = ${shares.id}::text`)
    .where(where).orderBy(...order).limit(limit)

  return toPage(
    records.map(({ actor, target, grant, ...record }) =>
      record.action.startsWith("share.") ? { ...record, actor, target, ...grant } : record
    )
  )
})
