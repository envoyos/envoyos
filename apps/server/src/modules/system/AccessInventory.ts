/**
 * Owner access lists and audit history. Resolve the cursor and fetch the page in one snapshot.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
import { devices, guests, invitations } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { events, families, vault } from "@envoyos/identity/Schema"
import { Forbidden } from "@envoyos/sdk/Errors"
import { shares } from "@envoyos/sharing/Schema"
import { and, desc, eq, gt, inArray, type SQL, sql, type SQLWrapper, type Table } from "drizzle-orm"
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

/** @internal */
export const accessInventory = Effect.fn("Access.inventory")(function*(
  section: "sessions" | "devices" | "guests" | "credentials" | "shares" | "audit",
  before?: string
) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now, apps } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()

  const page = (table: Table & { id: SQLWrapper }, time: SQLWrapper, scope?: SQL) => {
    const cursor = before
      ? sql`(${time}, ${table.id}) < (
        select ${time}, ${table.id} from ${table}
        where ${and(scope, eq(table.id, before))}
      )`
      : undefined

    return { where: and(scope, cursor), order: [desc(time), desc(table.id)] }
  }

  switch (section) {
    case "sessions": {
      const { where, order } = page(
        families,
        families.verified,
        and(eq(families.subject, actor.id), gt(families.expires, now))
      )

      return yield* tx.select({
        id: families.id,
        kind: families.kind,
        verified: families.verified,
        expires: families.expires
      }).from(families).where(where).orderBy(...order).limit(50)
    }
    case "devices": {
      const { where, order } = page(devices, devices.pairUntil, eq(devices.owner, actor.id))

      return yield* tx.select({
        id: devices.id,
        name: devices.label,
        kind: devices.kind,
        app: devices.app,
        actions: devices.actions,
        expires: devices.expires,
        lastUse: devices.lastUse,
        revoked: devices.revoked
      })
        .from(devices).where(where).orderBy(...order).limit(50)
    }
    case "guests": {
      const { where, order } = page(
        invitations,
        sql`coalesce(${invitations.createdAt}, 0)`,
        eq(invitations.owner, actor.id)
      )

      return yield* tx.select({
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
        .orderBy(...order).limit(50)
    }
    case "credentials": {
      const { where, order } = page(vault, sql`coalesce(${vault.createdAt}, 0)`, eq(vault.owner, actor.id))

      return yield* tx.select(credentialFields).from(vault).where(where).orderBy(...order).limit(50)
    }
    case "shares": {
      const { where, order } = page(shares, sql`coalesce(${shares.createdAt}, 0)`)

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
        .where(where).orderBy(...order).limit(50)

      return grants.map(({ unavailable, slug, ...grant }) => {
        const app = slug ?? grant.app
        const name = (grant.resourceName ?? grant.resource) + " (" + grant.resourceId.slice(0, 8) + ")"
        const row = { ...grant, app, name }

        if (grant.revoked !== null) return { ...row, status: "Revoked" }
        if (grant.expires <= now) return { ...row, status: "Expired" }
        if (unavailable || (grant.installationRevision === null && !apps.includes(grant.app))) {
          return { ...row, status: "Unavailable" }
        }
        if (grant.limit !== null && grant.uses >= grant.limit) return { ...row, status: "Limit reached" }

        return { ...row, status: "Active" }
      })
    }
    case "audit": {
      const { where, order } = page(events, events.at)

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
        .where(where).orderBy(...order).limit(50)

      return records.map(({ actor, target, grant, ...record }) =>
        record.action.startsWith("share.") ? { ...record, actor, target, ...grant } : record
      )
    }
  }
})
