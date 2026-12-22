/**
 * Owner schedule projections and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, or, sql } from "drizzle-orm"
import { Effect } from "effect"

import { attempts, runs } from "../Schema.ts"
import { occurrences, schedules } from "./Schema.ts"

/**
 * Matches schedules the owner can see: their own and the system's.
 * @internal
 */
export const visible = (owner: OwnerId) => or(eq(schedules.owner, owner), eq(schedules.owner, "system"))

/**
 * Lists active and paused schedules visible to the installation owner. `app` narrows the list to one app's schedules.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Schedules.list")(function*(owner: OwnerId, app?: string) {
  const db = yield* Database
  const rows = yield* db.select({
    schedule: schedules,
    retrySafe: sql<boolean>`exists(
    select 1 from jsonb_array_elements(${installations.release}->'manifest'->'jobs') as declared(value)
    where declared.value->>'name'=${schedules.job} and declared.value->>'retrySafe'='true'
  )`
  }).from(schedules)
    .leftJoin(installations, eq(schedules.app, sql<string>`${installations.id}::text`))
    .where(and(visible(owner), eq(schedules.deleted, false), app ? eq(schedules.app, app) : undefined))
    .orderBy(schedules.nextAt, schedules.id)

  return rows.map(({ schedule, retrySafe }) => ({
    ...schedule,
    retrySafe: schedule.installationRevision === null ||
      (!schedule.expiresAfterMs && retrySafe)
  }))
})

/**
 * Lists the manual and timed occurrences for one schedule.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Schedules.history")(function*(owner: OwnerId, id: string) {
  const db = yield* Database
  return yield* db.select({
    run: occurrences.run,
    status: runs.status,
    failure: runs.failure,
    attemptedAt: sql<
      number | null
    >`(select max(${attempts.started}) from ${attempts} where ${attempts.run}=${occurrences.run})`.mapWith(Number),
    delayMs: sql<number | null>`${occurrences.submittedAt}-${occurrences.scheduledAt}`.mapWith(Number),
    scheduledAt: occurrences.scheduledAt,
    submittedAt: occurrences.submittedAt,
    revision: occurrences.revision
  }).from(occurrences).innerJoin(schedules, eq(schedules.id, occurrences.schedule))
    .leftJoin(runs, eq(runs.id, occurrences.run))
    .where(and(visible(owner), eq(schedules.id, id)))
    .orderBy(desc(occurrences.submittedAt), occurrences.scheduledAt, occurrences.run).limit(100)
})
