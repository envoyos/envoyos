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
import { and, count, desc, eq, isNotNull, isNull, sum } from "drizzle-orm"
import { Effect } from "effect"

/** @internal */
export const storageInventory = Effect.fn("Storage.inventory")(function*(section: "storage" | "uploads") {
  const actor = yield* CurrentActor
  const request = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()
  const tx = yield* CurrentTransaction
  const owner = actor.id
  const apps = yield* tx.select({ id: installations.id, slug: installations.slug }).from(installations)
  const names = new Map<string, string>(apps.map((row) => [row.id, row.slug]))
  if (section === "uploads") {
    const transfers = yield* tx.select({
      id: uploads.id,
      app: uploads.app,
      bytes: uploads.bytes,
      state: uploads.state,
      name: uploads.name,
      created: uploads.createdAt,
      expires: uploads.expiresAt
    }).from(uploads).where(and(eq(uploads.owner, owner), heldReservation(request.now))).orderBy(desc(uploads.createdAt))
      .limit(100)
    const jobs = yield* tx.select({
      id: processingJobs.id,
      app: processingJobs.app,
      bytes: processingJobs.units,
      state: processingJobs.state,
      kind: processingJobs.kind,
      implementation: processingJobs.implementation,
      attempts: processingJobs.attempts,
      created: processingJobs.updatedAt,
      version: processingJobs.version,
      consent: processingJobs.consent
    }).from(processingJobs).where(eq(processingJobs.owner, owner)).orderBy(desc(processingJobs.updatedAt)).limit(100)
    return [
      ...transfers.map((row) => ({ ...row, app: names.get(row.app) ?? row.app, scope: row.app, section: "Transfer" })),
      ...jobs.map((row) => ({
        ...row,
        app: names.get(row.app) ?? row.app,
        scope: row.app,
        section: "Processing",
        name: row.kind
      }))
    ]
  }
  const existing = yield* tx.select({ app: quotas.app }).from(quotas).where(eq(quotas.owner, owner))
  const ids = [...new Set([...request.apps, ...apps.map((row) => row.id), ...existing.map((row) => row.app)])]
  const usage = yield* inventory(tx, ids, owner)
  const counts = yield* tx.select({ app: objects.app, total: count() }).from(objects).where(
    and(eq(objects.owner, owner), liveObject(request.now))
  ).groupBy(objects.app)
  const retired = yield* tx.select({ app: blobs.app, total: sum(blobs.bytes).mapWith(Number) }).from(blobs).where(
    and(eq(blobs.owner, owner), isNotNull(blobs.deletedAt), isNull(blobs.reclaimedAt))
  ).groupBy(blobs.app)
  const committed = yield* tx.select({
    app: objects.app,
    principal: uploads.principal,
    bytes: sum(objects.bytes).mapWith(Number)
  })
    .from(objects).leftJoin(uploads, eq(uploads.objectId, objects.id)).where(
      and(eq(objects.owner, owner), liveObject(request.now))
    )
    .groupBy(objects.app, uploads.principal)
  const pending = yield* tx.select({
    app: uploads.app,
    principal: uploads.principal,
    bytes: sum(uploads.bytes).mapWith(Number)
  })
    .from(uploads).where(and(eq(uploads.owner, owner), heldReservation(request.now))).groupBy(
      uploads.app,
      uploads.principal
    )
  const files = new Map(counts.map((row) => [row.app, row.total]))
  const retained = new Map(retired.map((row) => [row.app, row.total]))
  return ids.map((id) => {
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
  }).sort((a, b) => b.bytes - a.bytes || a.app.localeCompare(b.app))
})
