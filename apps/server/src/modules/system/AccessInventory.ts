/**
 * Owner access lists and audit history. Resolve the cursor and fetch the page in one snapshot.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { type Call, denied } from "@envoyos/identity/Contract"
import { events, families, vault } from "@envoyos/identity/Schema"
import { shares } from "@envoyos/sharing/Schema"
import { and, desc, eq, gt, type SQL, sql, type SQLWrapper, type Table } from "drizzle-orm"
import { Effect } from "effect"

import { credentialFields } from "../identity/CredentialInventory.ts"

/** @internal */
export const accessInventory = Effect.fn("Access.inventory")(function*(
  call: Call,
  section: "sessions" | "devices" | "guests" | "credentials" | "shares" | "audit",
  before?: string
) {
  if (call.actor?.kind !== "owner") return yield* denied

  const { tx, actor } = call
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
        and(eq(families.subject, actor.id), gt(families.expires, call.now))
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
        demo: sql<boolean>`${invitations.app} in ('alpha', 'beta')`,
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

      return yield* tx.select({
        id: shares.id,
        app: shares.app,
        audience: shares.audience,
        resource: shares.resourceType,
        actions: shares.actions,
        uses: shares.uses,
        expires: shares.expiresAt,
        revoked: shares.revokedAt
      })
        .from(shares).where(where).orderBy(...order).limit(50)
    }
    case "audit": {
      const { where, order } = page(events, events.at)

      return yield* tx.select({
        id: events.id,
        action: events.action,
        decision: events.decision,
        at: events.at,
        trace: events.trace
      }).from(events).where(where).orderBy(...order).limit(50)
    }
  }
})
