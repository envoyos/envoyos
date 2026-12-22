/**
 * Search providers for files and published reports, plus the sources registered apps add.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { revisions } from "@envoyos/events/Schema"
import { invitations } from "@envoyos/identity/access/Schema"
import { type GuestId, ObjectId, RunId } from "@envoyos/sdk/Identifiers"
import { type Provider, type RecordInput, registered, SearchError } from "@envoyos/search/Providers"
import { objects } from "@envoyos/storage/uploads/Schema"
import { reports, runs } from "@envoyos/workflows/Schema"
import { and, eq, gt, inArray, isNotNull, isNull, sql, type SQLWrapper } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { publicFiles } from "./PublicFiles.ts"
import { SearchSources } from "./SearchSources.ts"

const isUuid = Schema.is(Uuid)
const isRunId = Schema.is(RunId)
const isObjectId = Schema.is(ObjectId)

/**
 * Maps an owner note row to a search record.
 * @internal
 */
export const note = (row: { id: string; message: string; owner: string; revision: number | null }): RecordInput => ({
  id: row.id,
  owner: row.owner,
  title: row.message,
  text: row.message,
  revision: row.revision ?? 1
})

/**
 * Matches the revision row of one app resource.
 * @internal
 */
export const revisionFor = (
  app: string,
  kind: "item" | "demo" | "file",
  id: SQLWrapper
) => and(eq(revisions.app, app), eq(revisions.resource, kind), eq(revisions.resourceId, sql`${id}::text`))

/**
 * Builds the enumerate, load and resolve functions of a provider whose records belong to the owner.
 * @internal
 */
export function ownerRecords(
  rows: (after: string | undefined, limit: number, ids?: ReadonlyArray<string>) => ReturnType<Provider["enumerate"]>
): Pick<Provider, "enumerate" | "load" | "resolveMany"> {
  return {
    enumerate: rows,
    load: (id) => rows(undefined, 1, [id]),
    resolveMany: Effect.fnUntraced(function*(viewer, ids) {
      const wanted = viewer.audience === "owner" ? ids.filter(isUuid) : []
      if (!wanted.length) return new Map()

      const found = yield* rows(undefined, wanted.length, wanted)

      return new Map(found.filter((row) => row.owner === viewer.owner && !row.deleted).map((row) => [row.id, row]))
    })
  }
}

function files(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, ids?: ReadonlyArray<string>) {
    // File rows are keyed by object. A cursor or ID that is not an object ID matches nothing.
    const keys = ids?.filter(isObjectId)
    if (after !== undefined && !isObjectId(after) || keys?.length === 0) return []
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
      and(eq(objects.app, app), after ? gt(objects.id, after) : undefined, keys ? inArray(objects.id, keys) : undefined)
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
export const currentGrant = (app: string, guest: GuestId, now: number) =>
  and(
    eq(invitations.app, app),
    eq(invitations.guestId, guest),
    eq(invitations.confirmed, true),
    eq(invitations.revoked, false),
    gt(invitations.expires, now)
  )

function publishedReports(app: string): Provider {
  const rows = Effect.fnUntraced(function*(after: string | undefined, limit: number, ids?: ReadonlyArray<string>) {
    // Report rows are keyed by run. A cursor or ID that is not a run ID matches nothing.
    const keys = ids?.filter(isRunId)
    if (after !== undefined && !isRunId(after) || keys?.length === 0) return []
    const db = yield* Database
    const result = yield* db.select({ id: reports.run, resource: reports.resource, owner: runs.principal })
      .from(reports).innerJoin(runs, eq(reports.run, runs.id)).where(and(
        eq(runs.app, app),
        isNotNull(reports.published),
        isNull(reports.compensated),
        after ? gt(reports.run, after) : undefined,
        keys ? inArray(reports.run, keys) : undefined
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

/**
 * Builds the provider registry for enabled apps with separate public and private audiences.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const providers = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const extra = yield* SearchSources
  const registry: Array<Provider> = []

  for (const app of apps) {
    const sources = [...extra.get(app) ?? [], files(app), publicFiles(app), publishedReports(app)]

    // Every source is code the server ships, so a registration that breaks the route rules is a defect.
    if (!registered(sources)) return yield* Effect.die(new SearchError({ reason: "InvalidProvider" }))

    registry.push(...sources)
  }

  return registry
})
