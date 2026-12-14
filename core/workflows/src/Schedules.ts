/**
 * Recurring and one-time work with durable occurrence claims.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { and, desc, eq, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm"
import { Clock, Effect, Result, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { submitIn, validatePayload, workload } from "./Installed.ts"
import { validate } from "./Jobs.ts"
import { due, preview, type Rule, ScheduleError } from "./scheduling/Recurrence.ts"
import { occurrences, schedules } from "./scheduling/Schema.ts"
import { policies, runs } from "./Schema.ts"
import { terminal } from "./Transitions.ts"

type Schedule = typeof schedules.$inferSelect
type Request = Pick<Schedule, "owner" | "app" | "job" | "input">

type Dispatch = (tx: Transaction, request: Request & { readonly key: string }) => Effect.Effect<string, unknown>

interface Definition {
  readonly app: string
  readonly job: string
  readonly input: unknown
  readonly rule: Rule
  readonly misfire?: Schedule["misfire"]
  readonly catchUpLimit?: number
  readonly allowOverlap?: boolean
}

const visible = (owner: string) => or(eq(schedules.owner, owner), eq(schedules.owner, "system"))
const active = (owner: string, id: string) => and(visible(owner), eq(schedules.id, id), eq(schedules.deleted, false))

const prepare = Effect.fnUntraced(function*(definition: Definition) {
  const { job, app, rule, misfire = "catch_up_once", catchUpLimit = 10, allowOverlap = false } = definition
  if (!Number.isInteger(catchUpLimit) || catchUpLimit < 1 || catchUpLimit > 50) {
    return yield* new ScheduleError({ reason: "Invalid" })
  }
  if (misfire === "catch_up_all" && !allowOverlap) return yield* new ScheduleError({ reason: "Invalid" })

  const [nextAt] = yield* preview(rule, yield* Clock.currentTimeMillis)

  if (Schema.is(Schema.String.check(Schema.isUUID()))(app)) {
    const db = yield* Database
    const installationRevision = yield* db.transaction((tx) => Effect.gen(function*() {
      const current = yield* workload(tx, app, job)
      if (current.definition.intervalMinutes !== undefined) return yield* new ScheduleError({ reason: "Invalid" })

      yield* validatePayload(current.definition.input, definition.input)

      return current.revision
    }))

    return {
      job,
      app,
      input: definition.input,
      rule,
      misfire,
      catchUpLimit,
      allowOverlap,
      nextAt,
      installationRevision
    }
  }

  const input = yield* validate(app, job, definition.input).pipe(
    Effect.catch(() => new ScheduleError({ reason: "Invalid" }))
  )
  return { job, app, input, rule, misfire, catchUpLimit, allowOverlap, nextAt, installationRevision: null }
})

/**
 * Validates a schedule and persists its next UTC instant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const create = Effect.fn("Schedules.create")(function*(owner: string, definition: Definition) {
  const db = yield* Database
  const fields = yield* prepare(definition)
  const [added] = yield* db.insert(schedules).values({ id: randomUUID(), owner, ...fields }).returning()
  return added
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
  const fields = yield* prepare({
    app: "system",
    job: "search.repair",
    input: {},
    rule: { kind: "cron", expression: "0 3 * * *", timezone: "UTC" }
  })
  yield* db.insert(schedules).values({ id: repairId, owner: "system", ...fields }).onConflictDoNothing()
})

/**
 * Lists active and paused schedules visible to the installation owner.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Schedules.list")(function*(owner: string) {
  const db = yield* Database
  return yield* db.select().from(schedules).where(and(visible(owner), eq(schedules.deleted, false))).orderBy(
    schedules.nextAt,
    schedules.id
  )
})

/**
 * Lists the manual and timed occurrences for one schedule.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Schedules.history")(function*(owner: string, id: string) {
  const db = yield* Database
  return yield* db.select({
    run: occurrences.run,
    scheduledAt: occurrences.scheduledAt,
    submittedAt: occurrences.submittedAt,
    revision: occurrences.revision
  }).from(occurrences).innerJoin(schedules, eq(schedules.id, occurrences.schedule))
    .where(and(visible(owner), eq(schedules.id, id)))
    .orderBy(desc(occurrences.submittedAt), occurrences.scheduledAt, occurrences.run).limit(100)
})

/**
 * Revises, pauses, resumes or retires a schedule using optimistic concurrency.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Schedules.change")(function*(
  owner: string,
  id: string,
  revision: number,
  action: "pause" | "resume" | "delete" | Definition
) {
  const db = yield* Database
  const patch = typeof action === "object" ?
    yield* prepare(action)
    : action === "delete"
    ? { deleted: true, paused: true }
    : { paused: action === "pause" }
  if (id === repairId && typeof action === "object" && (action.job !== "search.repair" || action.app !== "system")) {
    return yield* new ScheduleError({ reason: "Invalid" })
  }

  const [updated] = yield* db.update(schedules).set({ ...patch, revision: revision + 1 })
    .where(and(active(owner, id), eq(schedules.revision, revision))).returning()
  if (!updated) return yield* new ScheduleError({ reason: "Conflict" })
  return updated
})

const busy = Effect.fnUntraced(function*(tx: Transaction, schedule: Schedule) {
  if (schedule.allowOverlap) return false
  const [running] = yield* tx.select({ id: runs.id }).from(occurrences).innerJoin(runs, eq(runs.id, occurrences.run))
    .where(
      and(
        eq(occurrences.schedule, schedule.id),
        notInArray(runs.status, terminal)
      )
    ).limit(1)
  return running !== undefined
})

const target = Effect.fnUntraced(function*(tx: Transaction, schedule: Schedule) {
  if (schedule.installationRevision === null) return

  const current = yield* workload(tx, schedule.app, schedule.job)
  if (schedule.installationRevision !== current.revision) return yield* new ScheduleError({ reason: "Conflict" })

  return current.definition
})

const submit = Effect.fnUntraced(
  function*(
    tx: Transaction,
    dispatch: Dispatch,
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
        const row = yield* submitIn(tx, app, owner, {
          job,
          version,
          key: identity,
          input: yield* Schema.decodeUnknownEffect(Schema.Json)(input)
        })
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
  function*(owner: string, id: string, key: string, dispatch: Dispatch, apps?: ReadonlyArray<string>) {
    const db = yield* Database
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [schedule] = yield* tx.select().from(schedules).where(and(active(owner, id), enabled(apps))).for("update")
      if (!schedule) return yield* new ScheduleError({ reason: "Missing" })
      const manual = "manual:" + key
      const [previous] = yield* tx.select({ run: occurrences.run, revision: occurrences.revision }).from(occurrences)
        .where(and(eq(occurrences.schedule, id), eq(occurrences.key, manual)))
      if (previous && previous.revision !== schedule.revision) return yield* new ScheduleError({ reason: "Conflict" })
      if (previous) return previous.run
      if (yield* busy(tx, schedule)) return yield* new ScheduleError({ reason: "Conflict" })

      const job = yield* target(tx, schedule)
      if (job?.intervalMinutes !== undefined) return yield* new ScheduleError({ reason: "Invalid" })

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
        and ${installations.status}='active' and ${installations.healthy}
    )`
  )

const ready = (now: number, apps: ReadonlyArray<string> | undefined) =>
  and(
    enabled(apps),
    eq(schedules.deleted, false),
    eq(schedules.paused, false),
    lte(schedules.nextAt, now),
    sql`not exists (
      select 1 from ${policies} where ${policies.app}::text=${schedules.app}
      and ${policies.state} in ('draining','stopped')
    )`
  )

/**
 * Claims due schedules and commits their occurrences and cursor updates atomically.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = Effect.fn("Schedules.tick")(function*(dispatch: Dispatch, apps?: ReadonlyArray<string>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  let cursor: { id: string; at: number } | undefined
  let remaining = 32
  let failed: { failure: unknown } | undefined

  // Failed transactions retain their due time. Advance the scan independently so they
  // cannot monopolize a full batch and starve unrelated applications.
  while (remaining > 0) {
    const after = cursor ? sql`(${schedules.nextAt},${schedules.id}) > (${cursor.at},${cursor.id})` : undefined
    const pending = yield* db.select({ id: schedules.id, at: schedules.nextAt }).from(schedules)
      .where(and(ready(now, apps), after)).orderBy(schedules.nextAt, schedules.id).limit(remaining)
    if (!pending.length) break

    for (const { id, at } of pending) {
      if (at === null) continue
      cursor = { id, at }
      const result = yield* db.transaction((tx) => Effect.gen(function*() {
        const [schedule] = yield* tx.select().from(schedules).where(and(ready(now, apps), eq(schedules.id, id)))
          .for("update", { skipLocked: true })
        if (!schedule || schedule.nextAt === null) return

        const job = yield* target(tx, schedule)
        // Older versions accepted these schedules. The worker already owns their UTC windows.
        if (job?.intervalMinutes !== undefined) {
          yield* tx.update(schedules).set({ paused: true, revision: schedule.revision + 1 }).where(eq(schedules.id, id))
          return
        }

        const { times, nextAt } = yield* due(schedule, schedule.nextAt, now)
        if (times.length && !(yield* busy(tx, schedule))) {
          for (const at of times) yield* submit(tx, dispatch, schedule, job?.version, String(at), now, at)
        }
        yield* tx.update(schedules).set({ nextAt }).where(eq(schedules.id, id))
      })).pipe(Effect.result)
      if (Result.isFailure(result)) failed ??= result
      else remaining--
    }
  }
  if (failed) return yield* Effect.fail(failed.failure)

  return remaining < 32
})
