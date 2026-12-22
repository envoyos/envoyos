/**
 * Reconcile signed recurring jobs after an installation commit. Preserve pauses across compatible updates.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { and, eq, isNotNull, isNull } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"
import { isDeepStrictEqual } from "node:util"

import { policy } from "../WorkerPolicies.ts"
import { invalidate } from "./Invalidate.ts"
import { preview } from "./Recurrence.ts"
import { scheduleChanges, schedules } from "./Schema.ts"

/**
 * Applies pending schedule declarations from installation releases, up to 32 apps per pass.
 * @internal
 */
export const reconcileSchedules = Effect.fn("Schedules.reconcile")(function*() {
  const db = yield* Database
  const changes = yield* db.select({ app: scheduleChanges.app }).from(scheduleChanges)
    .leftJoin(installations, eq(scheduleChanges.app, installations.id)).where(isNull(installations.restoring)).limit(32)
  for (const { app } of changes) {
    yield* db.transaction((tx) => Effect.gen(function*() {
      const [installation] = yield* tx.select().from(installations).where(eq(installations.id, app)).for("share")
      if (installation?.restoring) return

      // Leave the change queued until a passkey has established the owner.
      const [actor] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
      if (!actor) return
      const [pending] = yield* tx.delete(scheduleChanges).where(eq(scheduleChanges.app, app)).returning()
      if (!pending) return
      const now = yield* Clock.currentTimeMillis
      yield* policy(tx, app)
      const existing = yield* tx.select().from(schedules).where(
        and(eq(schedules.app, app), isNotNull(schedules.installationRevision))
      ).for("update")
      const retained = new Set<string>()
      if (
        installation?.credential && installation.status === "active" &&
        installation.grants.includes("jobs.run")
      ) {
        for (const job of installation.release.manifest.jobs ?? []) {
          if (!job.recurring || job.capabilities?.some((capability) => !installation.grants.includes(capability))) {
            continue
          }
          const old = existing.find((row) => row.declared && row.stableKey === job.name && row.owner === actor.id)
          const { rule, misfire = "catch_up_once", catchUpLimit = 10, expiresAfterMs = null } = job.recurring
          const fields = {
            job: job.name,
            stableKey: job.name,
            jobVersion: job.version,
            app,
            owner: actor.id,
            input: {},
            rule,
            misfire,
            catchUpLimit,
            expiresAfterMs,
            allowOverlap: misfire === "catch_up_all",
            installationRevision: installation.revision,
            declared: true
          }
          if (old) retained.add(old.id)
          if (
            old?.deleted ||
            old &&
              Object.entries(fields).every(([key, value]) => isDeepStrictEqual(old[key as keyof typeof old], value))
          ) continue

          const times = yield* preview(rule, now).pipe(Effect.catchTag("ScheduleError", () => Effect.succeed([])))
          const nextAt = old && isDeepStrictEqual(rule, old.rule) && old.nextAt !== null ? old.nextAt : times[0] ?? null
          const paused = nextAt === null || !!old?.paused
          if (!old) {
            yield* tx.insert(schedules).values({
              ...fields,
              id: randomUUID(),
              nextAt,
              paused,
              skipReason: paused ? "Invalid rule" : null
            })
          } else {
            yield* invalidate(tx, old.id, old.owner)
            yield* tx.update(schedules).set({
              ...fields,
              nextAt,
              paused,
              revision: old.revision + 1,
              skipReason: nextAt === null ? "Invalid rule" : null
            }).where(eq(schedules.id, old.id))
          }
        }
      }
      for (const row of existing) {
        if (row.deleted || row.paused || retained.has(row.id)) continue
        if (
          !row.declared && installation?.status === "active" && installation.grants.includes("jobs.run") &&
          row.installationRevision === installation.revision
        ) continue
        yield* invalidate(tx, row.id, row.owner)
        yield* tx.update(schedules).set({
          paused: true,
          revision: row.revision + 1,
          skipReason: "Installation changed"
        }).where(eq(schedules.id, row.id))
      }
    }))
  }
})
