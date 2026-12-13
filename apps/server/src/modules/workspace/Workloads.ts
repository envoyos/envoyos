/**
 * Owner controls for registered workloads and shared upload limits.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { audit, type Call, denied } from "@envoyos/identity/Contract"
import { registeredProducts } from "@envoyos/protocol/Application"
import { inventory, lockQuota, usage } from "@envoyos/storage/uploads/Quota"
import { quotas } from "@envoyos/storage/uploads/Schema"
import { and, eq } from "drizzle-orm"
import { Cron, Effect, Schema } from "effect"

import { extensions } from "../Applications.ts"

/** @internal */
export class QuotaConflict extends Schema.TaggedError<QuotaConflict>()("QuotaConflict", {}) {}

/** @internal */
export const workloads = Effect.fnUntraced(function*({ actor, apps, now, tx }: Call) {
  if (actor?.kind !== "owner") return yield* denied

  const storage = yield* inventory(tx, apps, actor.id)
  return yield* Effect.forEach(apps, (app) => Effect.gen(function*() {
    const [entry] = extensions([app])
    const product = registeredProducts.find((item) => item.id === app)
    const enabled = entry?.scheduler ? yield* entry.scheduler.enabled : false
    const capabilities = new Set(product?.capabilities)
    capabilities.add("storage")
    if (entry?.mcp) capabilities.add("mcp")
    if (entry?.scheduler) capabilities.add("schedules")
    if (entry?.search?.length) capabilities.add("search")
    if (product?.events?.length) capabilities.add("events")

    return {
      app,
      capabilities: [...capabilities],
      storage: storage(app),
      schedules: (entry?.scheduler?.schedules ?? []).map(({ name, cron }) => ({
        name,
        enabled,
        nextRun: enabled ? Cron.next(cron, now).getTime() : null
      }))
    }
  }))
})

/** @internal */
export const changeQuota = Effect.fnUntraced(function*(
  call: Call,
  { app, limit, previous }: { app: string; limit: number; previous: number }
) {
  const { actor, tx } = call
  if (actor?.kind !== "owner" || !actor.fresh || !call.apps.includes(app)) return yield* denied

  const current = yield* lockQuota(tx, app, actor.id)
  if (previous !== current) return yield* new QuotaConflict()
  const totals = yield* usage(tx, app, actor.id)
  if (limit < totals.stored + totals.reserved) return yield* new QuotaConflict()

  yield* tx.update(quotas).set({ limitBytes: limit }).where(and(eq(quotas.app, app), eq(quotas.owner, actor.id)))
  yield* audit(call, "storage.quota.changed", app + ":" + current + ":" + limit)
  return { ...totals, limit }
})
