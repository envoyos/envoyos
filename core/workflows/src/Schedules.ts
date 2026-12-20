/**
 * Recurring and one-time work with durable occurrence claims.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { InstallationId, type OwnerId, type RunId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, count, eq, inArray, isNull, lte, min, or, sql } from "drizzle-orm"
import { Clock, Effect, Result, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { submitIn, validatePayload, workload } from "./Installed.ts"
import { validate } from "./Jobs.ts"
import { reconcileSchedules } from "./scheduling/Declarations.ts"
import { visible } from "./scheduling/History.ts"
import { invalidate } from "./scheduling/Invalidate.ts"
import { due, preview, type Rule, ScheduleError } from "./scheduling/Recurrence.ts"
import { occurrences, schedules } from "./scheduling/Schema.ts"
import { nonTerminal, policies, runs } from "./Schema.ts"
import { policy } from "./WorkerPolicies.ts"

type Schedule = typeof schedules.$inferSelect
type Request = Pick<Schedule, "owner" | "app" | "job" | "input">

/**
 * Records one platform run for a due occurrence and returns its ID. Installation jobs bypass it. The scheduler
 * keeps the dispatcher's own error type, so a caller sees what a failed pass can fail with.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Dispatch<E> = (tx: Transaction, request: Request & { readonly key: string }) => Effect.Effect<RunId, E>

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

const busy = Effect.fnUntraced(function*(tx: Transaction, schedule: Schedule) {
  if (schedule.allowOverlap) return false
  const [running] = yield* tx.select({ id: runs.id }).from(occurrences).innerJoin(runs, eq(runs.id, occurrences.run))
    .where(
      and(
        eq(occurrences.schedule, schedule.id),
        inLiterals(runs.status, nonTerminal)
      )
    ).limit(1)
  return running !== undefined
})

const target = Effect.fnUntraced(function*(tx: Transaction, schedule: Schedule) {
  if (schedule.installationRevision === null) return

  const current = yield* workload(tx, schedule.app, schedule.job)
  if (
    schedule.installationRevision !== current.revision ||
    (schedule.jobVersion !== null && current.definition.version !== schedule.jobVersion)
  ) return yield* new ScheduleError({ reason: "Conflict" })

  return current.definition
})

const submit = Effect.fnUntraced(
  function*<D extends Dispatch<unknown>>(
    tx: Transaction,
    dispatch: D,
    schedule: Schedule,
    version: number | undefined,
    key: string,
    submittedAt: number,
    scheduledAt: number | null
  ) {
    const { owner, app, job, input, id, revision } = schedule
    const identity = "schedule:" + id + ":" + key
    const run = version === undefined
      ? yield* dispatch(tx, { owner, app, job, input, key: identity })
      : yield* Effect.gen(function*() {
        const row = yield* submitIn(
          tx,
          app,
          owner,
          {
            job,
            version,
            key: identity,
            input: yield* Schema.decodeUnknownEffect(Schema.Json)(input)
          },
          undefined,
          { schedule: id, revision, scheduledAt },
          undefined,
          scheduledAt !== null && schedule.expiresAfterMs !== null ? scheduledAt + schedule.expiresAfterMs : undefined
        )
        return row.id
      })
    yield* tx.insert(occurrences).values({ schedule: id, revision, key, scheduledAt, submittedAt, run })
    return run
  }
)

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

const enabled = (apps: ReadonlyArray<string> | undefined) =>
  or(
    and(isNull(schedules.installationRevision), apps ? inArray(schedules.app, ["system", ...apps]) : undefined),
    sql`exists (
      select 1 from ${installations} where ${installations.id}::text = ${schedules.app}
        and ${installations.revision}=${schedules.installationRevision}
        and ${installations.status}='active' and ${installations.healthy} and ${installations.restoring} is null
    )`
  )

const runnable = (apps: ReadonlyArray<string> | undefined) =>
  and(
    enabled(apps),
    eq(schedules.deleted, false),
    eq(schedules.paused, false),
    sql`not exists (
      select 1 from ${policies} where ${policies.app}::text=${schedules.app}
      and ${policies.state} in ('draining','stopped')
    )`
  )

const ready = (now: number, apps: ReadonlyArray<string> | undefined) => and(runnable(apps), lte(schedules.nextAt, now))

/**
 * Claims due schedules and commits their occurrences and cursor updates atomically.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = Effect.fn("Schedules.tick")(function*<D extends Dispatch<unknown>>(
  dispatch: D,
  apps?: ReadonlyArray<string>
) {
  const db = yield* Database
  yield* reconcileSchedules()
  const now = yield* Clock.currentTimeMillis

  // One due schedule in its own transaction. A failure keeps the due time, and the scan moves on.
  const advance = (id: string, app: string, installed: number | null) =>
    db.transaction((tx) => Effect.gen(function*() {
      // Acquire the same installation lock as workers before locking the schedule.
      const limits = installed !== null ? yield* policy(tx, app) : undefined
      const [schedule] = yield* tx.select().from(schedules).where(and(ready(now, apps), eq(schedules.id, id)))
        .for("update", { skipLocked: true })
      if (!schedule || schedule.nextAt === null) return false

      if (installed !== null) {
        const actor = yield* ownerOf(tx, schedule.owner)
        if (!actor) {
          yield* invalidate(tx, id, schedule.owner)
          yield* tx.update(schedules).set({
            paused: true,
            revision: schedule.revision + 1,
            skipReason: "Owner unavailable",
            lastSkippedAt: schedule.nextAt
          }).where(eq(schedules.id, id))
          return
        }
      }
      const job = yield* target(tx, schedule)
      // A job that owns its own periodic windows must never also receive owner-defined occurrences.
      if (job?.intervalMinutes !== undefined || job?.recurring && !schedule.declared) {
        yield* tx.update(schedules).set({ paused: true, revision: schedule.revision + 1 }).where(eq(schedules.id, id))
        return
      }

      const catchUpLimit = Math.min(schedule.catchUpLimit, limits?.capacity ?? schedule.catchUpLimit)
      const { times, nextAt } = yield* due({ ...schedule, catchUpLimit }, schedule.nextAt, now)
      const overlap = times.length > 0 && (yield* busy(tx, schedule))
      let skipped = times[0] !== schedule.nextAt
        ? { lastSkippedAt: schedule.nextAt, skipReason: times.length ? "Latest only" : "Missed" }
        : undefined
      if (limits && times.length && !overlap) {
        const [used] = yield* tx.select({ n: count() }).from(runs).where(
          and(eq(runs.app, app), inLiterals(runs.status, nonTerminal))
        )
        const eligible = times.filter((at) => schedule.expiresAfterMs === null || at + schedule.expiresAfterMs > now)
        if (used.n + eligible.length > limits.capacity) return false
      }
      for (const at of times) {
        if (overlap || schedule.expiresAfterMs !== null && at + schedule.expiresAfterMs <= now) {
          skipped = { lastSkippedAt: at, skipReason: overlap ? "Previous run active" : "Expired" }
          continue
        }
        yield* submit(tx, dispatch, schedule, job?.version, String(schedule.revision) + ":" + at, now, at)
      }
      if (schedule.misfire === "catch_up_all" && times.length === catchUpLimit && schedule.rule.kind !== "once") {
        const [extra] = yield* preview(schedule.rule, times[times.length - 1])
        if (extra <= now) skipped = { lastSkippedAt: extra, skipReason: "Catch-up limit" }
      }
      yield* tx.update(schedules).set({ nextAt, ...skipped }).where(eq(schedules.id, id))
    }))

  let cursor: { id: string; at: number } | undefined
  let remaining = 32
  let failed: Result.Failure<unknown, Effect.Error<ReturnType<typeof advance>>> | undefined

  // Failed transactions retain their due time. Advance the scan independently so they
  // cannot monopolize a full batch and starve unrelated applications.
  while (remaining > 0) {
    const after = cursor ? sql`(${schedules.nextAt},${schedules.id}) > (${cursor.at},${cursor.id})` : undefined
    const pending = yield* db.select({
      id: schedules.id,
      at: schedules.nextAt,
      app: schedules.app,
      installed: schedules.installationRevision
    }).from(schedules)
      .where(and(ready(now, apps), after)).orderBy(schedules.nextAt, schedules.id).limit(remaining)
    if (!pending.length) break

    for (const { id, at, app, installed } of pending) {
      if (at === null) continue
      cursor = { id, at }
      const result = yield* advance(id, app, installed).pipe(Effect.result)
      if (Result.isFailure(result)) failed ??= result
      else if (result.success !== false) remaining--
    }
  }
  if (failed) return yield* Effect.fail(failed.failure)
  if (remaining < 32) return Scheduler.Outcome.Worked()

  const [upcoming] = yield* db.select({ next: min(schedules.nextAt) }).from(schedules).where(runnable(apps))

  return Scheduler.idleUntil(upcoming.next)
})
