/**
 * Search providers for fixture items, demo notes, files and published reports.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { uuid } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { revisions } from "@envoyos/events/Schema"
import { demoItems, guests, invitations } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { ObjectId, RunId } from "@envoyos/sdk/Identifiers"
import { type Provider, type RecordInput, registered } from "@envoyos/search/Providers"
import { objects } from "@envoyos/storage/uploads/Schema"
import { reports, runs } from "@envoyos/workflows/Schema"
import { and, desc, eq, gt, isNotNull, isNull, sql, type SQLWrapper } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { alphaItems, betaItems } from "../fixtures/Schema.ts"
import { publicFiles } from "./PublicFiles.ts"

const isUuid = Schema.is(uuid)
const isRunId = Schema.is(RunId)
const isObjectId = Schema.is(ObjectId)
const note = (row: { id: string; message: string; owner: string; revision: number | null }): RecordInput => ({
  id: row.id,
  owner: row.owner,
  title: row.message,
  text: row.message,
  revision: row.revision ?? 1
})

const revisionFor = (
  app: string,
  kind: "item" | "demo" | "file",
  id: SQLWrapper
) => and(eq(revisions.app, app), eq(revisions.resource, kind), eq(revisions.resourceId, sql`${id}::text`))

function ownerRecords(
  rows: (after: string | undefined, limit: number, id?: string) => ReturnType<Provider["enumerate"]>
): Pick<Provider, "enumerate" | "load" | "resolve"> {
  return {
    enumerate: rows,
    load: (id) => rows(undefined, 1, id),
    resolve: Effect.fnUntraced(function*(viewer, id) {
      if (viewer.audience !== "owner" || !isUuid(id)) return
      const [row] = yield* rows(undefined, 1, id)
      return row?.owner === viewer.owner && !row.deleted ? row : undefined
    })
  }
}

function notes(app: string, table: typeof alphaItems | typeof betaItems): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, id?: string) {
    const db = yield* Database
    const result = yield* db.select({
      id: table.id,
      message: table.message,
      owner: owner.id,
      revision: revisions.revision
    }).from(table).crossJoin(owner)
      .leftJoin(revisions, revisionFor(app, "item", table.id)).where(
        and(after ? gt(table.id, after) : undefined, id ? eq(table.id, id) : undefined)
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

function files(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, id?: string) {
    // File rows are keyed by object. A cursor or ID that is not an object ID matches nothing.
    if (after !== undefined && !isObjectId(after) || id !== undefined && !isObjectId(id)) return []
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const result = yield* db.select({
      id: objects.id,
      owner: objects.owner,
      name: objects.name,
      revision: revisions.revision,
      created: objects.createdAt,
      deleted: objects.deletedAt,
      expires: objects.expiresAt
    }).from(objects).leftJoin(revisions, revisionFor(app, "file", objects.id)).where(
      and(eq(objects.app, app), after ? gt(objects.id, after) : undefined, id ? eq(objects.id, id) : undefined)
    ).orderBy(objects.id).limit(limit)

    return result.map((row) => {
      const removed = row.deleted ?? (row.expires !== null && row.expires <= now ? row.expires : null)
      return {
        id: row.id,
        owner: row.owner,
        title: removed === null ? row.name : "",
        text: "",
        revision: Math.max(row.revision ?? 0, removed === null ? row.created : Math.max(row.created + 1, removed)),
        deleted: removed !== null
      }
    })
  })

  return {
    app,
    kind: "file",
    route: "/" + app + "/storage/objects",
    suffix: "/content",
    ...ownerRecords(rows)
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

function publishedReports(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, id?: string) {
    // Report rows are keyed by run. A cursor or ID that is not a run ID matches nothing.
    if (after !== undefined && !isRunId(after) || id !== undefined && !isRunId(id)) return []
    const db = yield* Database
    const result = yield* db.select({ id: reports.run, resource: reports.resource, owner: runs.principal })
      .from(reports).innerJoin(runs, eq(reports.run, runs.id)).where(and(
        eq(runs.app, app),
        isNotNull(reports.published),
        isNull(reports.compensated),
        after ? gt(reports.run, after) : undefined,
        id ? eq(reports.run, id) : undefined
      )).orderBy(reports.run).limit(limit)

    return result.map(({ id, resource, owner }) => ({
      id,
      owner,
      title: "Report " + resource,
      text: "",
      revision: 1
    }))
  })

  return {
    app,
    kind: "report",
    route: "/" + app + "/runs",
    ...ownerRecords(rows)
  }
}

function demos(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, id?: string) {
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
          id ? eq(demoItems.id, id) : undefined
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
    load: (id) => rows(undefined, 1, id),
    resolve: Effect.fnUntraced(function*(viewer, id) {
      if (viewer.audience !== "guest" || !isUuid(id)) return
      const db = yield* Database
      const now = yield* Clock.currentTimeMillis
      const active = db.select({ id: invitations.id }).from(invitations).innerJoin(
        guests,
        eq(guests.id, invitations.guestId)
      ).where(and(currentGrant(app, viewer.owner, now), eq(guests.disabled, false))).orderBy(
        desc(invitations.expires),
        invitations.id
      ).limit(1).as("active_grant")

      const [item] = yield* db.select({
        id: demoItems.id,
        message: demoItems.message,
        grant: demoItems.grant,
        revision: revisions.revision
      }).from(demoItems).innerJoin(active, eq(active.id, demoItems.grant)).leftJoin(
        revisions,
        revisionFor(app, "demo", demoItems.id)
      )
        .where(eq(demoItems.id, id))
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
  const shared = [files(app), publicFiles(app), publishedReports(app)]
  const sources = table ? [notes(app, table), demos(app), ...shared] : shared
  if (!registered(sources)) throw new Error("Invalid search providers for " + app)
  return sources
})
