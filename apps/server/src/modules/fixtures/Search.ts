/**
 * Search providers for the reference apps: owner items and the demo notes guests add.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { revisions } from "@envoyos/events/Schema"
import { guests, invitations } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { GuestId } from "@envoyos/sdk/Identifiers"
import type { Provider } from "@envoyos/search/Providers"
import { and, desc, eq, gt, inArray } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { currentGrant, note, ownerRecords, revisionFor } from "../workspace/Providers.ts"
import { alphaItems, betaItems, demoItems } from "./Schema.ts"

const isUuid = Schema.is(Uuid)
const isGuest = Schema.is(GuestId)

function items(app: string, table: typeof alphaItems | typeof betaItems): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, ids?: ReadonlyArray<string>) {
    const db = yield* Database
    const result = yield* db.select({
      id: table.id,
      message: table.message,
      owner: owner.id,
      revision: revisions.revision
    }).from(table).crossJoin(owner)
      .leftJoin(revisions, revisionFor(app, "item", table.id)).where(
        and(after ? gt(table.id, after) : undefined, ids ? inArray(table.id, ids) : undefined)
      ).orderBy(table.id).limit(limit)
    return result.map(note)
  })

  return {
    app,
    kind: "item",
    route: "/" + app + "/items",
    ...ownerRecords(rows)
  }
}

function demos(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, ids?: ReadonlyArray<string>) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const result = yield* db.select({
      id: demoItems.id,
      message: demoItems.message,
      owner: guests.id,
      revision: revisions.revision
    }).from(demoItems)
      .innerJoin(invitations, eq(demoItems.grant, invitations.id)).innerJoin(
        guests,
        eq(guests.id, invitations.guestId)
      ).leftJoin(revisions, revisionFor(app, "demo", demoItems.id)).where(
        and(
          eq(invitations.app, app),
          eq(guests.disabled, false),
          eq(invitations.confirmed, true),
          eq(invitations.revoked, false),
          gt(invitations.expires, now),
          after ? gt(demoItems.id, after) : undefined,
          ids ? inArray(demoItems.id, ids) : undefined
        )
      ).orderBy(demoItems.id).limit(limit)
    return result.map(note)
  })

  return {
    app,
    kind: "demo",
    route: "/" + app + "/demo",
    listOnly: true,
    enumerate: rows,
    load: (id) => rows(undefined, 1, [id]),
    resolveMany: Effect.fnUntraced(function*(viewer, ids) {
      const wanted = viewer.audience === "guest" ? ids.filter(isUuid) : []
      if (!wanted.length || !isGuest(viewer.owner)) return new Map()

      const db = yield* Database
      const now = yield* Clock.currentTimeMillis
      const active = db.select({ id: invitations.id }).from(invitations).innerJoin(
        guests,
        eq(guests.id, invitations.guestId)
      ).where(and(currentGrant(app, viewer.owner, now), eq(guests.disabled, false))).orderBy(
        desc(invitations.expires),
        invitations.id
      ).limit(1).as("active_grant")

      const items = yield* db.select({
        id: demoItems.id,
        message: demoItems.message,
        grant: demoItems.grant,
        revision: revisions.revision
      }).from(demoItems).innerJoin(active, eq(active.id, demoItems.grant)).leftJoin(
        revisions,
        revisionFor(app, "demo", demoItems.id)
      )
        .where(inArray(demoItems.id, wanted))

      return new Map(
        items.filter((item) => item.grant === viewer.grantRevision).map((item) => [
          item.id,
          note({ ...item, owner: viewer.owner })
        ])
      )
    })
  }
}

/**
 * The item and demo providers of one reference app.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const fixtureProviders = (app: "alpha" | "beta"): ReadonlyArray<Provider> => [
  items(app, app === "alpha" ? alphaItems : betaItems),
  demos(app)
]
