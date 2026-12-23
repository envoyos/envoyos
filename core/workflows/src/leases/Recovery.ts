/**
 * Recovery of installed-app runs whose lease expired, whose deadline passed or whose installation changed.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { inLiterals } from "@envoyos/database/Columns"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import * as Strikes from "@envoyos/database/Strikes"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNotNull, isNull, lte, min, ne, notInArray, or, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { recoveryHold } from "../Approvals.ts"
import { attempts, nonTerminal, runs } from "../Schema.ts"
import { quarantine, transition } from "../Transitions.ts"
import { finish } from "./Settlement.ts"

// Reconciling runs wait for the owner, so recovery leaves them alone until their deadline.
const recoverable = nonTerminal.filter((status) => status !== "reconciling")

// An uncertain effect waits for the owner's journal decision, and a restore hold for the restore. A run that recovery
// set aside has no other way out, so it is abandoned at its deadline instead of holding app capacity forever.
const abandonable = and(
  eq(runs.status, "reconciling"),
  or(isNull(runs.failure), notInArray(runs.failure, ["EffectUncertain", recoveryHold]))
)

const revokedOrExpired = (now: number) =>
  and(
    isNotNull(runs.installationRevision),
    or(
      and(
        inLiterals(runs.status, recoverable),
        or(
          isNull(installations.id),
          ne(runs.installationRevision, installations.revision),
          ne(runs.restoreGeneration, installations.restoreGeneration),
          lte(attempts.lease, now),
          lte(runs.deadline, now),
          eq(runs.status, "cancelling")
        )
      ),
      and(abandonable, lte(runs.deadline, now))
    )
  )

const recoverRun = Effect.fnUntraced(function*(id: RunId, now: number) {
  const db = yield* Database

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      // Relock and recheck: a worker or another pass may have settled the run since the candidates were read.
      const [found] = yield* tx.select({
        row: runs,
        revision: installations.revision,
        restoreGeneration: installations.restoreGeneration,
        release: installations.release
      })
        .from(runs).leftJoin(installations, eq(runs.app, sql<string>`${installations.id}::text`))
        .leftJoin(attempts, and(eq(attempts.run, runs.id), eq(attempts.generation, runs.generation)))
        .where(and(eq(runs.id, id), revokedOrExpired(now)))
        .for("update", { of: runs, skipLocked: true })
      if (!found) return

      const { row, revision, restoreGeneration, release } = found
      if (row.status === "reconciling") {
        yield* transition(tx, row, "scheduler", "abandoned at deadline", { status: "failed", failure: "Abandoned" })
        return
      }

      const job = release?.manifest.jobs?.find((item) => item.name === row.job && item.version === row.version)
      const revoked = revision !== row.installationRevision || restoreGeneration !== row.restoreGeneration

      yield* finish(
        tx,
        row,
        now,
        revoked ? "AuthorizationChanged" : row.status === "cancelling" ? "Cancelled" : "LeaseExpired",
        revoked ? 0 : job?.attempts ?? 0
      )
    })
  )
})

const recoverBatch = Effect.fn("Workers.recover")(function*(strikes: Strikes.Strikes) {
  const now = yield* Clock.currentTimeMillis
  const db = yield* Database

  const candidates = yield* db.select({ id: runs.id }).from(runs)
    .leftJoin(installations, eq(runs.app, sql<string>`${installations.id}::text`))
    .leftJoin(attempts, and(eq(attempts.run, runs.id), eq(attempts.generation, runs.generation)))
    .where(revokedOrExpired(now))
    .limit(100)

  yield* Strikes.each(
    strikes,
    "Workflows.recoverInstalled failed",
    candidates.map(({ id }) => id),
    (id) => recoverRun(id, now),
    quarantine
  )

  if (candidates.length === 100) return Scheduler.Outcome.Worked()

  // Installation changes and cancellations wake the scheduler. Only leases and deadlines need a due time.
  const [open] = yield* db.select({ lease: min(attempts.lease), deadline: min(runs.deadline) }).from(runs)
    .leftJoin(
      attempts,
      and(eq(attempts.run, runs.id), eq(attempts.generation, runs.generation), isNull(attempts.finished))
    )
    .where(and(isNotNull(runs.installationRevision), or(inLiterals(runs.status, recoverable), abandonable)))

  return Scheduler.idleUntil(open.lease, open.deadline)
})

/**
 * Recovers expired leases, closes revoked generations and releases abandoned capacity of installed-app runs. Each run
 * recovers in its own transaction. A run that fails 3 passes in a row moves to `reconciling`, and fails as `Abandoned`
 * once its deadline passes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const recoverInstalled = () => recoverBatch(Strikes.make(3))
