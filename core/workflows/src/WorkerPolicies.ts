/**
 * Per-installation admission, dispatch windows and emergency stops.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { workerPolicy, type workerStatus } from "@envoyos/protocol/Workflows"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { and, count, eq, gt, inArray, min, sql } from "drizzle-orm"
import { Clock, DateTime, Effect, Schema } from "effect"

import { conflict, invalid, JobError } from "./Jobs.ts"
import { attempts, policies, runs } from "./Schema.ts"
import { transition } from "./Transitions.ts"

type Policy = typeof policies.$inferSelect

const defaults = {
  state: "active",
  concurrency: 3,
  capacity: 1000,
  startMinute: 0,
  endMinute: 1440,
  timezone: "UTC",
  revision: 0
} as const

const policyInput = Schema.Struct(workerPolicy)

/**
 * Locks the installation's job queue for the transaction and returns its worker policy, or the defaults.
 * @internal
 */
export const policy = Effect.fnUntraced(function*(tx: Transaction, app: string) {
  yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"jobs:" + app},0))`)
  const [current] = yield* tx.select().from(policies).where(eq(policies.app, app))

  return current ?? { ...defaults, app }
})

/**
 * Resolve explicit and default policies for job-enabled installations.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const list = Effect.fn("Workers.policies")(function*() {
  const db = yield* Database
  const rows = yield* db.select({
    id: installations.id,
    name: installations.name,
    slug: installations.slug,
    policy: policies
  })
    .from(installations).leftJoin(policies, eq(policies.app, installations.id))
    .where(
      and(eq(installations.status, "active"), sql`jsonb_array_length(${installations.release}->'manifest'->'jobs') > 0`)
    )
    .orderBy(installations.slug)

  return rows.map(({ id, name, slug, policy }) => ({ ...defaults, app: id, ...policy, name: name ?? slug }))
})

/**
 * Whether the policy's daily window is open at `now`. A window whose end precedes its start spans midnight. The
 * policy's zone was validated when it was saved.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function openAt(limits: Pick<Policy, "startMinute" | "endMinute" | "timezone">, now: number) {
  const local = DateTime.makeZonedUnsafe(now, { timeZone: limits.timezone })
  const minute = DateTime.getPart(local, "hour") * 60 + DateTime.getPart(local, "minute")
  return limits.startMinute < limits.endMinute
    ? minute >= limits.startMinute && minute < limits.endMinute
    : minute >= limits.startMinute || minute < limits.endMinute
}

/**
 * The next instant at or after `now` when the window is open. A parked claim sleeps until then, because the window
 * opening changes no row that could wake it. A clock change can move the opening; the recheck then asks again.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function opensAt(limits: Pick<Policy, "startMinute" | "endMinute" | "timezone">, now: number) {
  if (openAt(limits, now)) return now

  const local = DateTime.makeZonedUnsafe(now, { timeZone: limits.timezone })
  const today = DateTime.setParts(local, {
    hour: Math.floor(limits.startMinute / 60),
    minute: limits.startMinute % 60,
    second: 0,
    millisecond: 0
  })

  return DateTime.toEpochMillis(DateTime.toEpochMillis(today) > now ? today : DateTime.add(today, { days: 1 }))
}

/**
 * Lists each job-enabled installation's policy with the reason its queue is or is not dispatching. The reasons are
 * computed only when an owner inspects the queue.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fn("Workers.inspect")(function*() {
  const db = yield* Database
  const limits = yield* list()
  const now = yield* Clock.currentTimeMillis
  const ids = limits.map((item) => item.app).filter(Schema.is(InstallationId))
  const apps = yield* db.select({
    id: installations.id,
    healthy: installations.healthy,
    grants: installations.grants,
    release: installations.release
  }).from(installations).where(inArray(installations.id, ids))
  const pending = yield* db.select({
    app: runs.app,
    job: runs.job,
    status: runs.status,
    due: min(runs.due),
    total: count(),
    leases: sql<number>`count(*) filter (where ${attempts.lease} > ${now} and ${attempts.finished} is null)`.mapWith(
      Number
    )
  }).from(runs).leftJoin(attempts, and(eq(attempts.run, runs.id), eq(attempts.generation, runs.generation)))
    .where(
      and(
        inArray(runs.app, ids),
        gt(runs.deadline, now),
        inArray(runs.status, ["running", "cancelling", "waiting_approval", "waiting_capacity", "retrying"])
      )
    )
    .groupBy(runs.app, runs.job, runs.status)

  return limits.map((item) => {
    const app = apps.find((row) => row.id === item.app)
    const rows = pending.filter((row) => row.app === item.app)
    const busy = rows.filter((row) => row.status === "running" || row.status === "cancelling")
    const queue = rows.filter((row) => row.status === "waiting_capacity" || row.status === "retrying")
    const active = busy.reduce((sum, row) => sum + row.leases, 0)
    const queued = queue.reduce((sum, row) => sum + row.total, 0)
    const oldest = queue.reduce((at, row) => Math.min(at, row.due ?? now), now)
    const ready = queue.filter((row) => row.due !== null && row.due <= now)

    function reason(): typeof workerStatus.Type["reason"] {
      if (item.state !== "active") return item.state
      if (!app?.healthy) return "unhealthy"
      if (!app.grants.includes("jobs.run")) return "permission"
      if (!queue.length) {
        if (rows.some((row) => row.status === "waiting_approval")) return "approval"
        return active ? "running" : "idle"
      }
      if (!openAt(item, now)) return "window"
      if (!ready.length) return "retry"
      if (busy.reduce((n, row) => n + row.total, 0) >= item.concurrency) return "capacity"

      const allowed = app.release.manifest.jobs?.filter((job) =>
        ready.some((row) => row.job === job.name) &&
        job.capabilities?.every((key) => app.grants.includes(key)) !== false
      )
      if (!allowed?.length) return "permission"
      const free = allowed.some((job) =>
        busy.reduce((n, row) => n + (row.job === job.name ? row.total : 0), 0) < job.concurrency
      )
      return free ? "queued" : "capacity"
    }

    return { ...item, dispatch: { active, queued, oldestSeconds: Math.floor((now - oldest) / 1000), reason: reason() } }
  })
})

/**
 * A stop fences pending runs even when the owner immediately resumes dispatch. Every caller gets the protocol bounds,
 * so a payload outside them fails with `Invalid`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Workers.change")(function*(actor: string, app: string, raw: typeof policyInput.Type) {
  const input = yield* Schema.decodeUnknownEffect(policyInput)(raw).pipe(
    Effect.mapError(() => new JobError({ reason: "Invalid" }))
  )
  if (input.startMinute === input.endMinute) return yield* invalid
  if (!Schema.is(InstallationId)(app)) return yield* new JobError({ reason: "Missing" })

  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select({ restoring: installations.restoring }).from(installations)
      .where(eq(installations.id, app)).for("share")

    if (!row) return yield* new JobError({ reason: "Missing" })
    if (row.restoring) return yield* new JobError({ reason: "Denied" })

    const current = yield* policy(tx, app)
    if (current.revision !== input.revision) return yield* conflict

    const next = { ...input, app, revision: current.revision + 1 }
    yield* tx.insert(policies).values(next).onConflictDoUpdate({ target: policies.app, set: next })

    if (next.state === "stopped") {
      const pending = yield* tx.select().from(runs).where(
        and(eq(runs.app, app), inArray(runs.status, ["waiting_capacity", "running", "retrying", "waiting_approval"]))
      ).for("update")

      for (const run of pending) {
        yield* transition(tx, run, actor, "emergency stop", {
          status: run.status === "running" ? "cancelling" : "cancelled"
        })
      }
    }

    return next
  }))
})
