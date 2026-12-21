/**
 * Owner-only storage summaries. Keep physical keys, fingerprints and job output out of Console.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden } from "@envoyos/sdk/Errors"
import { heldReservation, inventory, liveObject } from "@envoyos/storage/uploads/Quota"
import { blobs, objects, processingJobs, quotas, uploads } from "@envoyos/storage/uploads/Schema"
import { and, count, desc, eq, inArray, isNotNull, isNull, lt, or, sum } from "drizzle-orm"
import { Effect } from "effect"

const pageSize = 100

const currentOwner = Effect.gen(function*() {
  const actor = yield* CurrentActor
  if (actor?.kind !== "owner") return yield* new Forbidden()

  return actor.id
})

const appNames = Effect.gen(function*() {
  const tx = yield* CurrentTransaction
  const apps = yield* tx.select({ id: installations.id, slug: installations.slug }).from(installations)

  return new Map<string, string>(apps.map((row) => [row.id, row.slug]))
})

/**
 * One page of storage use, 100 applications ordered by ID. `before` is the `next` of the previous page. Usage is read
 * only for the applications on the page.
 * @internal
 */
export const storagePage = Effect.fn("Storage.page")(function*(before: string | undefined) {
  const owner = yield* currentOwner
  const request = yield* RequestContext
  const tx = yield* CurrentTransaction
  const names = yield* appNames

  const existing = yield* tx.select({ app: quotas.app }).from(quotas).where(eq(quotas.owner, owner))
  const all = [...new Set([...request.apps, ...names.keys(), ...existing.map((row) => row.app)])].sort()
  const remaining = before === undefined ? all : all.filter((id) => id > before)
  const ids = remaining.slice(0, pageSize)
  const next = remaining.length > pageSize ? ids[ids.length - 1] : null

  const usage = yield* inventory(tx, ids, owner)
  const counts = yield* tx.select({ app: objects.app, total: count() }).from(objects).where(
    and(eq(objects.owner, owner), inArray(objects.app, ids), liveObject(request.now))
  ).groupBy(objects.app)
  const retired = yield* tx.select({ app: blobs.app, total: sum(blobs.bytes).mapWith(Number) }).from(blobs).where(
    and(eq(blobs.owner, owner), inArray(blobs.app, ids), isNotNull(blobs.deletedAt), isNull(blobs.reclaimedAt))
  ).groupBy(blobs.app)
  const committed = yield* tx.select({
    app: objects.app,
    principal: uploads.principal,
    bytes: sum(objects.bytes).mapWith(Number)
  })
    .from(objects).leftJoin(uploads, eq(uploads.objectId, objects.id)).where(
      and(eq(objects.owner, owner), inArray(objects.app, ids), liveObject(request.now))
    )
    .groupBy(objects.app, uploads.principal)
  const pending = yield* tx.select({
    app: uploads.app,
    principal: uploads.principal,
    bytes: sum(uploads.bytes).mapWith(Number)
  })
    .from(uploads).where(and(eq(uploads.owner, owner), inArray(uploads.app, ids), heldReservation(request.now)))
    .groupBy(uploads.app, uploads.principal)

  const files = new Map(counts.map((row) => [row.app, row.total]))
  const retained = new Map(retired.map((row) => [row.app, row.total]))
  const items = ids.map((id) => {
    const { stored, reserved, limit } = usage(id)
    // The billed owner also owns native objects and derivatives without upload rows.
    const principals = new Map<string, { principal: string; used: number; reserved: number }>([
      [owner, { principal: "Owner", used: stored, reserved }]
    ])
    for (const [rows, field] of [[committed, "used"], [pending, "reserved"]] as const) {
      for (const row of rows) {
        if (row.app !== id || !row.principal || row.principal === owner) continue
        const user = principals.get(row.principal) ?? { principal: "Uploader " + principals.size, used: 0, reserved: 0 }
        user[field] += Number(row.bytes)
        principals.get(owner)![field] -= Number(row.bytes)
        principals.set(row.principal, user)
      }
    }
    return {
      principals: [...principals.values()],
      id,
      app: names.get(id) ?? id,
      objects: files.get(id) ?? 0,
      bytes: stored,
      reserved,
      limit,
      retained: retained.get(id) ?? 0
    }
  })

  return { items, next }
})

const cursorOf = (time: number, id: string) => time + "." + id

/**
 * One page of upload activity: held reservations and processing jobs, newest first by creation and last attempt.
 * The page is a keyset over both tables on `(time, id)`, so rows written during paging never shift a later page.
 * `before` is the `next` of the previous page.
 * @internal
 */
export const uploadsPage = Effect.fn("Storage.uploadsPage")(function*(before: string | undefined) {
  const owner = yield* currentOwner
  const request = yield* RequestContext
  const tx = yield* CurrentTransaction
  const names = yield* appNames

  const [time, id] = before === undefined ? [] : before.split(".")
  const transfers = yield* tx.select({
    id: uploads.id,
    app: uploads.app,
    bytes: uploads.bytes,
    state: uploads.state,
    name: uploads.name,
    created: uploads.createdAt,
    expires: uploads.expiresAt
  }).from(uploads).where(and(
    eq(uploads.owner, owner),
    heldReservation(request.now),
    time === undefined ? undefined : or(
      lt(uploads.createdAt, Number(time)),
      and(eq(uploads.createdAt, Number(time)), lt(uploads.id, id))
    )
  )).orderBy(desc(uploads.createdAt), desc(uploads.id)).limit(pageSize + 1)
  const jobs = yield* tx.select({
    id: processingJobs.id,
    app: processingJobs.app,
    bytes: processingJobs.units,
    state: processingJobs.state,
    kind: processingJobs.kind,
    implementation: processingJobs.implementation,
    attempts: processingJobs.attempts,
    updated: processingJobs.updatedAt,
    version: processingJobs.version,
    consent: processingJobs.consent
  }).from(processingJobs).where(and(
    eq(processingJobs.owner, owner),
    time === undefined ? undefined : or(
      lt(processingJobs.updatedAt, Number(time)),
      and(eq(processingJobs.updatedAt, Number(time)), lt(processingJobs.id, id))
    )
  )).orderBy(desc(processingJobs.updatedAt), desc(processingJobs.id)).limit(pageSize + 1)

  const merged = [
    ...transfers.map((row) => ({
      at: row.created,
      item: { ...row, app: names.get(row.app) ?? row.app, scope: row.app, section: "Transfer" as const }
    })),
    ...jobs.map((row) => ({
      at: row.updated,
      item: {
        ...row,
        app: names.get(row.app) ?? row.app,
        scope: row.app,
        section: "Processing" as const,
        name: row.kind
      }
    }))
    // Lowercase UUID text sorts like PostgreSQL's uuid order, so this matches the keyset above.
  ].sort((a, b) => b.at - a.at || (a.item.id < b.item.id ? 1 : a.item.id > b.item.id ? -1 : 0))
  const shown = merged.slice(0, pageSize)
  const last = shown[shown.length - 1]

  return {
    items: shown.map(({ item }) => item),
    next: merged.length > pageSize && last ? cursorOf(last.at, last.item.id) : null
  }
})
