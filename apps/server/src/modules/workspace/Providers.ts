/**
 * Search providers for fixtures, sandbox items and stored files.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { uuid as identifier } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { demoItems, guests, invitations } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import type { Provider, RecordInput } from "@envoyos/search/Providers"
import { objects } from "@envoyos/storage/uploads/Schema"
import { and, desc, eq, gt } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { alphaItems, betaItems } from "../fixtures/Schema.ts"
import { publicFiles } from "./PublicFiles.ts"

const uuid = Schema.is(identifier)
const note = (row: { id: string; message: string; owner: string }): RecordInput => ({
  id: row.id,
  owner: row.owner,
  title: row.message,
  text: row.message,
  revision: 1
})

function notes(app: string, table: typeof alphaItems | typeof betaItems): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, id?: string) {
    const db = yield* Database
    const result = yield* db.select({ id: table.id, message: table.message, owner: owner.id }).from(table).crossJoin(
      owner
    ).where(and(after ? gt(table.id, after) : undefined, id ? eq(table.id, id) : undefined)).orderBy(table.id).limit(
      limit
    )
    return result.map(note)
  })

  return {
    app,
    kind: "item",
    route: "/" + app + "/items",
    enumerate: rows,
    resolve: Effect.fnUntraced(function*(viewer, id) {
      if (viewer.audience !== "owner" || !uuid(id)) return
      const [row] = yield* rows(undefined, 1, id)
      return row?.owner === viewer.owner ? row : undefined
    })
  }
}

function files(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, id?: string) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const result = yield* db.select({
      id: objects.id,
      owner: objects.owner,
      name: objects.name,
      created: objects.createdAt,
      deleted: objects.deletedAt,
      expires: objects.expiresAt
    }).from(objects).where(
      and(eq(objects.app, app), after ? gt(objects.id, after) : undefined, id ? eq(objects.id, id) : undefined)
    ).orderBy(objects.id).limit(limit)

    return result.map((row) => {
      const removed = row.deleted ?? (row.expires !== null && row.expires <= now ? row.expires : null)
      return {
        id: row.id,
        owner: row.owner,
        title: removed === null ? row.name : "",
        text: "",
        revision: removed === null ? row.created : Math.max(row.created + 1, removed),
        deleted: removed !== null
      }
    })
  })

  return {
    app,
    kind: "file",
    route: "/" + app + "/storage/objects",
    suffix: "/content",
    enumerate: rows,
    resolve: Effect.fnUntraced(function*(viewer, id) {
      if (viewer.audience !== "owner" || !uuid(id)) return
      const [row] = yield* rows(undefined, 1, id)
      return row?.owner === viewer.owner && !row.deleted ? row : undefined
    })
  }
}

/**
 * Builds a predicate for an unexpired confirmed guest invitation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const currentGrant = (app: string, guest: string, now: number) =>
  and(
    eq(invitations.app, app),
    eq(invitations.guestId, guest),
    eq(invitations.confirmed, true),
    eq(invitations.revoked, false),
    gt(invitations.expires, now)
  )

function demos(app: string): Provider {
  return {
    app,
    kind: "demo",
    route: "/" + app + "/demo",
    listOnly: true,
    enumerate: Effect.fnUntraced(function*(after, limit) {
      const db = yield* Database
      const now = yield* Clock.currentTimeMillis
      const rows = yield* db.select({ id: demoItems.id, message: demoItems.message, owner: guests.id }).from(demoItems)
        .innerJoin(invitations, eq(demoItems.grant, invitations.id)).innerJoin(
          guests,
          eq(guests.id, invitations.guestId)
        ).where(
          and(
            eq(invitations.app, app),
            eq(guests.disabled, false),
            eq(invitations.confirmed, true),
            eq(invitations.revoked, false),
            gt(invitations.expires, now),
            after ? gt(demoItems.id, after) : undefined
          )
        ).orderBy(demoItems.id).limit(limit)
      return rows.map(note)
    }),
    resolve: Effect.fnUntraced(function*(viewer, id) {
      if (viewer.audience !== "guest" || !uuid(id)) return
      const db = yield* Database
      const now = yield* Clock.currentTimeMillis
      const active = db.select({ id: invitations.id }).from(invitations).innerJoin(
        guests,
        eq(guests.id, invitations.guestId)
      ).where(and(currentGrant(app, viewer.owner, now), eq(guests.disabled, false))).orderBy(
        desc(invitations.expires),
        invitations.id
      ).limit(1).as("active_grant")

      const [item] = yield* db.select({ id: demoItems.id, message: demoItems.message, grant: demoItems.grant }).from(
        demoItems
      ).innerJoin(active, eq(active.id, demoItems.grant)).where(eq(demoItems.id, id))
      if (item && item.grant === viewer.grantRevision) return note({ ...item, owner: viewer.owner })
    })
  }
}

/**
 * Builds the provider registry for enabled apps with separate public and private audiences.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const providers = (apps: ReadonlyArray<string>) => apps.flatMap((app) => {
  const table = app === "alpha" ? alphaItems : app === "beta" ? betaItems : undefined
  return table ? [notes(app, table), demos(app), files(app), publicFiles(app)] : [files(app), publicFiles(app)]
})
