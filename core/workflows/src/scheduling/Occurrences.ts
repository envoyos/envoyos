/**
 * Occurrence submission shared by manual triggers and the scheduler tick.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { inLiterals } from "@envoyos/database/Columns"
import type { Transaction } from "@envoyos/database/Database"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { ScheduleProof, submitIn, workload } from "../Installed.ts"
import { nonTerminal, runs } from "../Schema.ts"
import { ScheduleError } from "./Recurrence.ts"
import { occurrences, schedules } from "./Schema.ts"

/**
 * A schedule row as stored.
 * @internal
 */
export type Schedule = typeof schedules.$inferSelect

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

/**
 * Whether a schedule that forbids overlap still has an unfinished run.
 * @internal
 */
export const busy = Effect.fnUntraced(function*(tx: Transaction, schedule: Schedule) {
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

/**
 * The current job definition of an installation schedule, or nothing for a platform schedule. Fails with a conflict
 * when the installation revision or job version moved since the schedule was saved.
 * @internal
 */
export const target = Effect.fnUntraced(function*(tx: Transaction, schedule: Schedule) {
  if (schedule.installationRevision === null) return

  const current = yield* workload(tx, schedule.app, schedule.job)
  if (
    schedule.installationRevision !== current.revision ||
    (schedule.jobVersion !== null && current.definition.version !== schedule.jobVersion)
  ) return yield* new ScheduleError({ reason: "Conflict" })

  return current.definition
})

/**
 * Submits the run for one occurrence and records the occurrence under its key.
 * @internal
 */
export const submit = Effect.fnUntraced(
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
          ScheduleProof.make({ schedule: id, revision, scheduledAt }),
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
 * Schedules whose platform app is allowed or whose installation is active, healthy and not restoring.
 * @internal
 */
export const enabled = (apps: ReadonlyArray<string> | undefined) =>
  or(
    and(isNull(schedules.installationRevision), apps ? inArray(schedules.app, ["system", ...apps]) : undefined),
    sql`exists (
      select 1 from ${installations} where ${installations.id}::text = ${schedules.app}
        and ${installations.revision}=${schedules.installationRevision}
        and ${installations.status}='active' and ${installations.healthy} and ${installations.restoring} is null
    )`
  )
