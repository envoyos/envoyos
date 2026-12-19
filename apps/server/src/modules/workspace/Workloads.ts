/**
 * Owner controls for registered workloads and shared upload limits.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { attempts, blockedCapabilities, pausedSchedules } from "@envoyos/database/schema/Workloads"
import { audit, type Call } from "@envoyos/identity/Contract"
import { Forbidden, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { documents } from "@envoyos/search/Schema"
import { inventory, lockQuota, usage } from "@envoyos/storage/uploads/Quota"
import { quotas } from "@envoyos/storage/uploads/Schema"
import { and, desc, eq, inArray } from "drizzle-orm"
import { type Config, Cron, Effect, Schema } from "effect"

interface ScheduleSource {
  readonly id: string
  readonly scheduler: {
    readonly enabled: Config.Config<boolean>
    readonly schedules: ReadonlyArray<{ readonly name: string; readonly cron: Cron.Cron }>
  }
}

/** @internal */
export class QuotaConflict extends Schema.TaggedError<QuotaConflict>()("QuotaConflict", {}) {}

/** @internal */
export const workloads = Effect.fnUntraced(
  function*({ actor, apps, now, tx }: Call, modules: ReadonlyArray<ScheduleSource> = []) {
    if (actor?.kind !== "owner") return yield* new Forbidden()

    const storage = yield* inventory(tx, apps, actor.id)
    const blocked = yield* tx.select().from(blockedCapabilities).where(inArray(blockedCapabilities.app, apps))
    const paused = yield* tx.select().from(pausedSchedules).where(inArray(pausedSchedules.app, apps))

    return yield* Effect.forEach(apps, (app) => Effect.gen(function*() {
      const entry = modules.find((item) => item.id === app)
      const enabled = entry?.scheduler ? yield* entry.scheduler.enabled : false
      const capabilities = new Set<string>()
      if (entry?.scheduler) capabilities.add("schedules")

      const runs = yield* tx.select({
        id: attempts.id,
        name: attempts.name,
        kind: attempts.kind,
        status: attempts.status,
        startedAt: attempts.startedAt,
        finishedAt: attempts.finishedAt,
        trace: attempts.trace
      }).from(attempts).where(eq(attempts.app, app)).orderBy(desc(attempts.startedAt), desc(attempts.id)).limit(50)

      return {
        app,
        runs,
        capabilities: [...capabilities],
        blocked: blocked.filter((row) => row.app === app).map((row) => row.capability),
        storage: storage(app),
        schedules: (entry?.scheduler?.schedules ?? []).map(({ name, cron }) => {
          const stopped = paused.some((row) => row.app === app && row.name === name)
          return {
            name,
            enabled,
            paused: stopped,
            nextRun: enabled && !stopped ? Cron.next(cron, now).getTime() : null
          }
        })
      }
    }))
  }
)

/** @internal */
export const changeQuota = Effect.fnUntraced(function*(
  call: Call,
  { app, limit, previous }: { app: string; limit: number; previous: number }
) {
  const { actor, tx } = call
  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!call.apps.includes(app)) return yield* new Missing()

  const current = yield* lockQuota(tx, app, actor.id)
  if (previous !== current) return yield* new QuotaConflict()
  const totals = yield* usage(tx, app, actor.id)
  if (limit < totals.stored + totals.reserved) return yield* new QuotaConflict()

  yield* tx.update(quotas).set({ limitBytes: limit }).where(and(eq(quotas.app, app), eq(quotas.owner, actor.id)))
  yield* audit(call, "storage.quota.changed", app + ":" + current + ":" + limit)
  return { ...totals, limit }
})

/** @internal */
export const changeSchedule = Effect.fnUntraced(function*(
  call: Call,
  input: { app: string; name: string; paused: boolean },
  modules: ReadonlyArray<ScheduleSource> = []
) {
  const { actor, tx } = call
  const { app, name, paused } = input
  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!call.apps.includes(app)) return yield* new Missing()

  const entry = modules.find((item) => item.id === app)
  if (!entry?.scheduler?.schedules.some((item) => item.name === name)) return yield* new Missing()

  if (paused) yield* tx.insert(pausedSchedules).values({ app, name }).onConflictDoNothing()
  else yield* tx.delete(pausedSchedules).where(and(eq(pausedSchedules.app, app), eq(pausedSchedules.name, name)))
  yield* audit(call, paused ? "schedule.paused" : "schedule.resumed", name)
  return input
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
  if (!call.apps.includes(app)) return yield* new Missing()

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
