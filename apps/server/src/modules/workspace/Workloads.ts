/**
 * Owner controls for the workloads of registered and installed apps: schedules, recent runs, capability blocks and
 * shared upload limits.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { active, listActive } from "@envoyos/applications/Registry"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { audit, type Call } from "@envoyos/identity/Contract"
import { Forbidden, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { documents } from "@envoyos/search/Schema"
import { inventory, lockQuota, usage } from "@envoyos/storage/uploads/Quota"
import { quotas } from "@envoyos/storage/uploads/Schema"
import { change } from "@envoyos/workflows/Schedules"
import { occurrences, schedules } from "@envoyos/workflows/scheduling/Schema"
import { runs, terminal } from "@envoyos/workflows/Schema"
import { and, desc, eq, exists, inArray } from "drizzle-orm"
import { Effect, Schema } from "effect"

// Every app can have its storage writes, MCP access and search visibility blocked.
const capabilities = ["storage", "mcp", "search"] as const

/** @internal */
export class QuotaConflict extends Schema.TaggedError<QuotaConflict>()("QuotaConflict", {}) {}

// A registered app is always present. An installation must be active, healthy and enrolled.
const requireApp = (call: Call, app: string) => call.apps.includes(app) ? Effect.void : Effect.asVoid(active(call, app))

/** @internal */
export const workloads = Effect.fnUntraced(function*(call: Call) {
  const { actor, tx } = call
  if (actor?.kind !== "owner") return yield* new Forbidden()

  const installed = yield* listActive(call)
  const apps = [...call.apps, ...installed.map((row) => row.id)]

  const storage = yield* inventory(tx, apps, actor.id)
  const blocked = yield* tx.select().from(blockedCapabilities).where(inArray(blockedCapabilities.app, apps))
  const jobs = yield* tx.select({
    id: schedules.id,
    app: schedules.app,
    name: schedules.job,
    revision: schedules.revision,
    paused: schedules.paused,
    nextRun: schedules.nextAt
  }).from(schedules).where(and(
    inArray(schedules.app, apps),
    eq(schedules.owner, actor.id),
    eq(schedules.deleted, false)
  )).orderBy(schedules.nextAt, schedules.id)

  return yield* Effect.forEach(apps, (app) =>
    Effect.gen(function*() {
      const recent = yield* tx.select({
        id: runs.id,
        name: runs.job,
        status: runs.status,
        startedAt: runs.created,
        updated: runs.updated,
        origin: runs.originatingSpan,
        scheduled: exists(tx.select({ run: occurrences.run }).from(occurrences).where(eq(occurrences.run, runs.id)))
      }).from(runs).where(eq(runs.app, app)).orderBy(desc(runs.created), desc(runs.id)).limit(50)

      return {
        app,
        capabilities: [...capabilities],
        blocked: blocked.filter((row) => row.app === app).map((row) => row.capability),
        storage: storage(app),
        runs: recent.map((run) => ({
          id: run.id,
          name: run.name,
          kind: run.scheduled ? "schedule" as const : "workflow" as const,
          status: run.status,
          startedAt: run.startedAt,
          finishedAt: terminal.includes(run.status) ? run.updated : null,
          // The originating span is `traceId:spanId`.
          trace: run.origin?.split(":")[0] ?? null
        })),
        schedules: jobs.filter((job) => job.app === app).map(({ app: _, ...job }) => job)
      }
    }))
})

/** @internal */
export const changeQuota = Effect.fnUntraced(function*(
  call: Call,
  { app, limit, previous }: { app: string; limit: number; previous: number }
) {
  const { actor, tx } = call
  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  yield* requireApp(call, app)

  const current = yield* lockQuota(tx, app, actor.id)
  if (previous !== current) return yield* new QuotaConflict()
  const totals = yield* usage(tx, app, actor.id)
  if (limit < totals.stored + totals.reserved) return yield* new QuotaConflict()

  yield* tx.update(quotas).set({ limitBytes: limit }).where(and(eq(quotas.app, app), eq(quotas.owner, actor.id)))
  yield* audit(call, "storage.quota.changed", app + ":" + current + ":" + limit)
  return { ...totals, limit }
})

/**
 * Pauses or resumes one of the owner's schedules for `app`. `revision` is the schedule revision the owner saw, so a
 * concurrent edit fails with `ScheduleError` `Conflict`.
 *
 * @internal
 */
export const changeSchedule = Effect.fnUntraced(function*(
  call: Call,
  input: { app: string; id: string; revision: number; paused: boolean }
) {
  const { actor, tx } = call
  const { app, id, revision, paused } = input
  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  yield* requireApp(call, app)

  const [schedule] = yield* tx.select({ app: schedules.app }).from(schedules).where(and(
    eq(schedules.id, id),
    eq(schedules.owner, actor.id),
    eq(schedules.deleted, false)
  ))
  if (schedule?.app !== app) return yield* new Missing()

  const changed = yield* change(actor.id, id, revision, paused ? "pause" : "resume")
  yield* audit(call, paused ? "schedule.paused" : "schedule.resumed", id)
  return { app, id, revision: changed.revision, paused: changed.paused }
})

/** @internal */
export const changeCapability = Effect.fnUntraced(function*(
  call: Call,
  input: typeof blockedCapabilities.$inferSelect & { blocked: boolean }
) {
  const { actor, tx } = call
  const { app, capability, blocked } = input
  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  yield* requireApp(call, app)

  if (capability === "storage") yield* lockQuota(tx, app, actor.id)
  const changed = blocked
    ? yield* tx.insert(blockedCapabilities).values({ app, capability }).onConflictDoNothing().returning()
    : yield* tx.delete(blockedCapabilities).where(and(
      eq(blockedCapabilities.app, app),
      eq(blockedCapabilities.capability, capability)
    )).returning()
  if (!changed.length) return input

  if (capability === "search") {
    yield* tx.update(documents).set({ deliveredTo: null }).where(eq(documents.app, app))
  }

  yield* audit(call, blocked ? "capability.blocked" : "capability.enabled", app + ":" + capability)
  return input
})
