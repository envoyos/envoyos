/**
 * Recurring and one-time work with durable occurrence claims.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { and, desc, eq, inArray, lte, notInArray, or } from "drizzle-orm"
import { Clock, Effect, Result } from "effect"
import { randomUUID } from "node:crypto"

import { validate } from "./Jobs.ts"
import { due, preview, type Rule, ScheduleError } from "./scheduling/Recurrence.ts"
import { occurrences, schedules } from "./scheduling/Schema.ts"
import { runs } from "./Schema.ts"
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

  const input = yield* validate(app, job, definition.input).pipe(
    Effect.catch(() => new ScheduleError({ reason: "Invalid" }))
  )
  const [nextAt] = yield* preview(rule, yield* Clock.currentTimeMillis)

  return { job, app, input, rule, misfire, catchUpLimit, allowOverlap, nextAt }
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

const submit = Effect.fnUntraced(
  function*(
    tx: Transaction,
    dispatch: Dispatch,
    schedule: Schedule,
    key: string,
    submittedAt: number,
    scheduledAt: number | null
  ) {
    const { owner, app, job, input, id, revision } = schedule
    const run = yield* dispatch(tx, { owner, app, job, input, key: "schedule:" + id + ":" + key })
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
      return yield* submit(tx, dispatch, schedule, manual, yield* Clock.currentTimeMillis, null)
    }))
  }
)

const enabled = (apps: ReadonlyArray<string> | undefined) =>
  apps ? inArray(schedules.app, ["system", ...apps]) : undefined

const ready = (now: number, apps: ReadonlyArray<string> | undefined) =>
  and(enabled(apps), eq(schedules.deleted, false), eq(schedules.paused, false), lte(schedules.nextAt, now))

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
  const pending = yield* db.select({ id: schedules.id }).from(schedules).where(ready(now, apps)).orderBy(
    schedules.nextAt,
    schedules.id
  ).limit(32)

  // A failed submission rolls back its own cursor without blocking unrelated schedules.
  const results = yield* Effect.forEach(pending, ({ id }) =>
    db.transaction((tx) => Effect.gen(function*() {
      const [schedule] = yield* tx.select().from(schedules).where(and(ready(now, apps), eq(schedules.id, id)))
        .for("update", { skipLocked: true })
      if (!schedule || schedule.nextAt === null) return

      const { times, nextAt } = yield* due(schedule, schedule.nextAt, now)
      if (times.length && !(yield* busy(tx, schedule))) {
        for (const at of times) yield* submit(tx, dispatch, schedule, String(at), now, at)
      }
      yield* tx.update(schedules).set({ nextAt }).where(eq(schedules.id, id))
    })).pipe(Effect.result))
  for (const result of results) if (Result.isFailure(result)) return yield* Effect.fail(result.failure)
})
