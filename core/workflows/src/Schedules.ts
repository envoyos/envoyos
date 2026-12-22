/**
 * Recurring and one-time work with durable occurrence claims.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { InstallationId, type OwnerId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { validatePayload, workload } from "./Installed.ts"
import { validate } from "./Jobs.ts"
import { visible } from "./scheduling/History.ts"
import { invalidate } from "./scheduling/Invalidate.ts"
import { busy, type Dispatch, enabled, type Schedule, submit, target } from "./scheduling/Occurrences.ts"
import { due, preview, type Rule, ScheduleError } from "./scheduling/Recurrence.ts"
import { occurrences, schedules } from "./scheduling/Schema.ts"
import { policy } from "./WorkerPolicies.ts"

const installation = Schema.is(Uuid)

interface Definition {
  readonly app: string
  readonly job: string
  readonly input: unknown
  readonly rule: Rule
  readonly misfire?: Schedule["misfire"]
  readonly catchUpLimit?: number
  readonly expiresAfterMs?: number
  readonly allowOverlap?: boolean
}

const active = (owner: OwnerId, id: string) => and(visible(owner), eq(schedules.id, id), eq(schedules.deleted, false))

const prepare = Effect.fnUntraced(function*(tx: Transaction, definition: Definition) {
  const { job, app, rule, misfire = "catch_up_once", catchUpLimit = 10, allowOverlap = false } = definition

  if (!Number.isInteger(catchUpLimit) || catchUpLimit < 1 || catchUpLimit > 50) {
    return yield* new ScheduleError({ reason: "Invalid" })
  }
  if (misfire === "catch_up_all" && !allowOverlap) return yield* new ScheduleError({ reason: "Invalid" })

  const [nextAt] = yield* preview(rule, yield* Clock.currentTimeMillis)

  if (installation(app)) {
    const installation = yield* workload(tx, app, job)
    if (installation.definition.intervalMinutes !== undefined || installation.definition.recurring) {
      return yield* new ScheduleError({ reason: "Invalid" })
    }

    if (
      installation.definition.capabilities?.includes("notifications.send") &&
      (!definition.expiresAfterMs || !definition.misfire)
    ) {
      return yield* new ScheduleError({ reason: "Invalid" })
    }

    yield* validatePayload(installation.definition.input, definition.input)

    return {
      job,
      app,
      input: definition.input,
      rule,
      misfire,
      catchUpLimit,
      allowOverlap,
      nextAt,
      installationRevision: installation.revision,
      jobVersion: installation.definition.version,
      expiresAfterMs: definition.expiresAfterMs ?? null
    }
  }

  const input = yield* validate(app, job, definition.input).pipe(
    Effect.catch(() => new ScheduleError({ reason: "Invalid" }))
  )

  return {
    job,
    app,
    input,
    rule,
    misfire,
    catchUpLimit,
    allowOverlap,
    nextAt,
    installationRevision: null,
    jobVersion: null,
    expiresAfterMs: definition.expiresAfterMs ?? null
  }
})

/**
 * Validates a schedule and persists its next UTC instant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const create = Effect.fn("Schedules.create")(function*(owner: OwnerId, definition: Definition) {
  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const fields = yield* prepare(tx, definition)
    const [added] = yield* tx.insert(schedules).values({ id: randomUUID(), owner, ...fields }).returning()

    return added
  }))
})

// A deleted row preserves the owner's choice across restarts.
const repairId = "e3225afb-fb6a-45f2-b70c-d634eee3cb01"

/**
 * Installs daily search repair once and respects subsequent edits and deletion.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const installRepair = Effect.fn("Schedules.installRepair")(function*() {
  const db = yield* Database

  yield* db.transaction((tx) => Effect.gen(function*() {
    const fields = yield* prepare(tx, {
      app: "system",
      job: "search.repair",
      input: {},
      rule: { kind: "cron", expression: "0 3 * * *", timezone: "UTC" }
    })

    yield* tx.insert(schedules).values({ id: repairId, owner: "system", ...fields }).onConflictDoNothing()
  }))
})

export { history, list } from "./scheduling/History.ts"

/**
 * Revises, pauses, resumes or retires a schedule using optimistic concurrency.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Schedules.change")(function*(
  owner: OwnerId,
  id: string,
  revision: number,
  action: "pause" | "resume" | "delete" | Definition
) {
  const db = yield* Database

  if (id === repairId && typeof action === "object" && (action.job !== "search.repair" || action.app !== "system")) {
    return yield* new ScheduleError({ reason: "Invalid" })
  }

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [current] = yield* tx.select().from(schedules).where(active(owner, id))
    if (!current || current.revision !== revision) return yield* new ScheduleError({ reason: "Conflict" })
    if (typeof action === "object" && (current.declared || current.stableKey !== null && current.app !== action.app)) {
      return yield* new ScheduleError({ reason: "Invalid" })
    }

    if (current.installationRevision !== null) {
      if (!Schema.is(InstallationId)(current.app)) return yield* new ScheduleError({ reason: "Conflict" })

      const [app] = yield* tx.select({ restoring: installations.restoring }).from(installations)
        .where(eq(installations.id, current.app)).for("share")
      if (app?.restoring) return yield* new ScheduleError({ reason: "Conflict" })

      yield* policy(tx, current.app)
    }

    let patch: Partial<Schedule> = typeof action === "object" ?
      yield* prepare(tx, action)
      : action === "delete"
      ? { deleted: true, paused: true }
      : { paused: action === "pause" }

    if (action === "resume") {
      const job = yield* target(tx, current)
      if (current.declared && (!job?.recurring || current.nextAt === null)) {
        return yield* new ScheduleError({ reason: "Invalid" })
      }

      // A pause says "do not run", so occurrences inside it are skipped, never caught up. Advancing from the
      // paused cursor keeps an interval's phase. A one-time rule whose time passed resumes with no next run.
      const now = yield* Clock.currentTimeMillis
      if (current.nextAt !== null && current.nextAt <= now) {
        const { nextAt } = yield* due({ ...current, misfire: "skip" }, current.nextAt, now)
        patch = { ...patch, nextAt, lastSkippedAt: current.nextAt, skipReason: "Paused" }
      }
    }

    const [updated] = yield* tx.update(schedules).set({ ...patch, revision: revision + 1 })
      .where(and(active(owner, id), eq(schedules.revision, revision))).returning()
    if (!updated) return yield* new ScheduleError({ reason: "Conflict" })

    if (current.installationRevision !== null) yield* invalidate(tx, current.id, owner)

    return updated
  }))
})

/**
 * Submits one manual occurrence per key and rejects overlapping work when requested.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const trigger = Effect.fn("Schedules.trigger")(
  function*<D extends Dispatch<unknown>>(
    owner: OwnerId,
    id: string,
    key: string,
    dispatch: D,
    apps?: ReadonlyArray<string>
  ) {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [existing] = yield* tx.select().from(schedules).where(active(owner, id))
      if (existing?.installationRevision != null) yield* policy(tx, existing.app)

      const [schedule] = yield* tx.select().from(schedules).where(and(active(owner, id), enabled(apps))).for("update")
      if (!schedule) return yield* new ScheduleError({ reason: "Missing" })

      const manual = "manual:" + key
      const [previous] = yield* tx.select({ run: occurrences.run, revision: occurrences.revision }).from(occurrences)
        .where(and(eq(occurrences.schedule, id), eq(occurrences.key, manual)))
      if (previous && previous.revision !== schedule.revision) return yield* new ScheduleError({ reason: "Conflict" })
      if (previous) return previous.run
      if (schedule.paused || (yield* busy(tx, schedule))) return yield* new ScheduleError({ reason: "Conflict" })

      const job = yield* target(tx, schedule)
      if (job && (!job.retrySafe || schedule.expiresAfterMs !== null || job.intervalMinutes !== undefined)) {
        return yield* new ScheduleError({ reason: "Invalid" })
      }

      return yield* submit(tx, dispatch, schedule, job?.version, manual, yield* Clock.currentTimeMillis, null)
    }))
  }
)
