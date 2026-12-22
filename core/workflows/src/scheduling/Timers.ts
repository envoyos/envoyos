/**
 * App timers are scoped to one owner and installation. A lease may only act for its own principal.
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { type TimerCommand, TimerStatus } from "@envoyos/sdk/Jobs"
import { and, count, eq, isNotNull } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"
import { isDeepStrictEqual } from "node:util"

import { validatePayload, workload } from "../Installed.ts"
import { conflict, invalid, JobError } from "../Jobs.ts"
import { policy } from "../WorkerPolicies.ts"
import { invalidate } from "./Invalidate.ts"
import { preview } from "./Recurrence.ts"
import { schedules } from "./Schema.ts"

/**
 * Previews, sets, inspects or cancels an app timer for one owner and resource.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const timerOperation = Effect.fn("Schedules.timer")(function*(
  tx: Transaction,
  app: string,
  principal: string,
  resource: string,
  command: typeof TimerCommand.Type
) {
  const now = yield* Clock.currentTimeMillis
  if (command._tag === "PreviewTimer") return yield* preview(command.rule, now)

  const actor = yield* ownerOf(tx, principal)
  if (!actor) return yield* new JobError({ reason: "Denied" })

  const key = "timer" in command ? command.timer.key : command.key
  if (resource !== ("timer" in command ? command.timer.job : key)) return yield* new JobError({ reason: "Denied" })

  const limits = yield* policy(tx, app)
  const scope = and(eq(schedules.owner, actor), eq(schedules.app, app), eq(schedules.declared, false))
  const [old] = yield* tx.select().from(schedules).where(and(scope, eq(schedules.stableKey, key))).for("update")
  const view = Schema.decodeUnknownEffect(TimerStatus)

  if (command._tag === "CancelTimer" || command._tag === "InspectTimer") {
    if (!old) return yield* new JobError({ reason: "Missing" })
    if (command._tag === "InspectTimer") return yield* view(old)
    if (old.revision !== command.revision || old.deleted) return yield* conflict

    const [cancelled] = yield* tx.update(schedules).set({
      deleted: true,
      paused: true,
      nextAt: null,
      revision: old.revision + 1
    }).where(eq(schedules.id, old.id)).returning()
    yield* invalidate(tx, old.id, principal)

    return yield* view(cancelled)
  }

  const { job, version, input, rule, misfire = "catch_up_once", catchUpLimit = 10, expiresAfterMs = null } =
    command.timer

  const current = yield* workload(tx, app, job)
  if (current.definition.version !== version) return yield* conflict
  if (current.definition.intervalMinutes || current.definition.recurring) return yield* invalid
  if (
    current.definition.capabilities?.includes("notifications.send") &&
    (!command.timer.misfire || expiresAfterMs === null)
  ) return yield* invalid

  yield* validatePayload(current.definition.input, input)

  const fields = {
    job,
    jobVersion: version,
    input,
    rule,
    misfire,
    catchUpLimit,
    expiresAfterMs,
    allowOverlap: misfire === "catch_up_all",
    installationRevision: current.revision
  }

  if (command._tag === "Register" && old) {
    if (
      old.deleted ||
      !Object.entries(fields).every(([name, value]) => isDeepStrictEqual(old[name as keyof typeof old], value))
    ) return yield* conflict

    return yield* view(old)
  }

  if (command._tag === "Replace" && (!old || old.revision !== command.revision || old.deleted)) return yield* conflict
  if (limits.state === "draining" || limits.state === "stopped") return yield* new JobError({ reason: "Denied" })

  const [nextAt] = yield* preview(rule, now)
  if (old) {
    const [updated] = yield* tx.update(schedules).set({
      ...fields,
      nextAt,
      paused: old.paused,
      revision: old.revision + 1
    })
      .where(eq(schedules.id, old.id)).returning()
    yield* invalidate(tx, old.id, principal)

    return yield* view(updated)
  }

  const [used] = yield* tx.select({ total: count() }).from(schedules).where(
    and(scope, isNotNull(schedules.nextAt), eq(schedules.deleted, false))
  )
  if (used.total >= 10000) return yield* new JobError({ reason: "Busy" })

  const [created] = yield* tx.insert(schedules).values({
    ...fields,
    id: randomUUID(),
    app,
    owner: actor,
    stableKey: key,
    nextAt
  }).returning()

  return yield* view(created)
})
