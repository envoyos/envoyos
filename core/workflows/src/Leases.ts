/**
 * Fenced outbound assignments for workers authenticated by an installation credential.
 * @stability unstable
 * @since 0.0.1
 */
import { requireCredentialHeader } from "@envoyos/applications/Registry"
import type { Release } from "@envoyos/applications/Release"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import * as Strikes from "@envoyos/database/Strikes"
import { executions, rules } from "@envoyos/events/Schema"
import type { Call } from "@envoyos/identity/Contract"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { InstallationId, type OwnerId, type RunId } from "@envoyos/sdk/Identifiers"
import type { Command, Lease } from "@envoyos/sdk/Jobs"
import { and, eq, gt, inArray, isNotNull, isNull, lte, min, ne, or, sql } from "drizzle-orm"
import { Clock, Context, Effect, Metric, Random, Schema } from "effect"

import { released } from "./Approvals.ts"
import { dispatchOrder } from "./DispatchPolicy.ts"
import { AutomationProof, ScheduleProof, submitIn, TelegramProof, ToolProof, validatePayload } from "./Installed.ts"
import { conflict, JobError } from "./Jobs.ts"
import { pauseStep, unfinished } from "./Journal.ts"
import { leaseMs } from "./machines/Access.ts"
import * as RecentlyUsed from "./RecentlyUsed.ts"
import { schedules } from "./scheduling/Schema.ts"
import { attempts, nonTerminal, type Run, runs, steps } from "./Schema.ts"
import { locked, quarantine, transition } from "./Transitions.ts"
import { openAt, opensAt, policy } from "./WorkerPolicies.ts"

const finish = Effect.fnUntraced(
  function*(tx: Transaction, row: Run, now: number, reason: string, attemptLimit: number, output?: Schema.Json) {
    const pending = yield* unfinished(tx, row)
    if (pending && output !== undefined) return yield* conflict
    if (pending?.state === "started" && pending.mode === "external") {
      return yield* pauseStep(tx, row, now, pending.name, "uncertain")
    }

    const failures = row.failures + 1
    const retryAt = now + Math.min(300000, 5000 * 2 ** row.failures) + (yield* Random.nextIntBetween(0, 1000))
    const status = row.status === "cancelling" ? "cancelled" : now >= row.deadline ?
      "timed_out" :
      output !== undefined ?
      "completed" :
      failures < attemptLimit && retryAt < row.deadline
      ? "retrying"
      : "failed"

    if (pending && !(status === "retrying" && pending.state === "delayed")) {
      if (pending.mode === "deduplicated" && pending.state === "started" && status !== "retrying") {
        return yield* pauseStep(tx, row, now, pending.name, "uncertain")
      }
      yield* tx.update(steps).set({
        state: status === "retrying" ? "retryable" : status === "cancelled" ? "cancelled" : "refused",
        due: status === "retrying" ? retryAt : null,
        updated: now
      }).where(and(eq(steps.run, row.id), eq(steps.name, pending.name)))
    }

    yield* tx.update(attempts).set({ finished: now, lease: null, outcome: status }).where(
      and(eq(attempts.run, row.id), eq(attempts.generation, row.generation))
    )

    yield* transition(tx, row, "worker", reason, {
      status,
      ...(status === "completed"
        ? { output, progress: 100, failure: null }
        : status === "cancelled"
        ? { failure: null }
        : { failure: reason, failures }),
      ...(status === "retrying" && { generation: row.generation + 1, due: retryAt })
    })
  }
)

/**
 * A worker presented the credential of an installation that a restore is activating. It waits and polls again.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Restoring extends Schema.TaggedError<Restoring>()("Restoring", {}) {}

type CachedRelease = { readonly revision: number; readonly digest: string; readonly release: Release }

/**
 * The release of each recently polling installation, so idle claims skip reading and parsing the release document. A
 * release change bumps the revision, and the digest names the release descriptor, so both fence a stale entry. It
 * holds 1024 installations and is shared by every worker poll in the process.
 * @internal
 */
export const Releases = Context.Reference<RecentlyUsed.RecentlyUsed<string, CachedRelease>>(
  "@envoyos/workflows/Leases/Releases",
  { defaultValue: () => RecentlyUsed.make(1024) }
)

/** @internal A valid worker starting under the candidate credentials must wait for activation. */
export const workerCredential = Effect.fnUntraced(function*(call: Call, id: string, token: string) {
  const header = yield* requireCredentialHeader(call, id, token).pipe(
    Effect.catchTag("Unauthorized", (error) => Effect.gen(function*() {
      if (!Schema.is(InstallationId)(id)) return yield* error
      const [row] = yield* call.tx.select({ id: installations.id }).from(installations).where(and(
        eq(installations.id, id),
        isNotNull(installations.restoring),
        eq(installations.credential, sha256Base64Url(token))
      ))
      if (row) return yield* new Restoring()
      return yield* error
    }))
  )

  const releases = yield* Releases
  const cached = releases.get(header.id)
  if (cached?.revision === header.revision && cached.digest === header.digest) {
    return { ...header, release: cached.release }
  }

  // The header read holds a share lock on the row, so it is still there.
  const [{ release }] = yield* call.tx.select({ release: installations.release }).from(installations).where(
    eq(installations.id, header.id)
  )
  releases.set(header.id, { revision: header.revision, digest: header.digest, release })

  return { ...header, release }
})

/**
 * Authenticate and process one poll or renewal in a short transaction. Recheck the tool grant on every handoff.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fn("Workers.dispatch")(function*<E>(
  call: Call,
  token: string,
  command: typeof Command.Type,
  allowed: (tx: Transaction, app: string, owner: OwnerId, proof: typeof ToolProof.Type) => Effect.Effect<boolean, E>,
  currentLink?: (tx: Transaction, owner: OwnerId) => Effect.Effect<{ readonly link: string } | null, E>
) {
  const { tx } = call
  const { worker, operation, installation: app } = command
  const installation = yield* workerCredential(call, app, token)

  if (
    installation.slug !== command.application || installation.release.manifest.version !== command.release ||
    !installation.grants.includes("jobs.run")
  ) return yield* new JobError({ reason: "Denied" })

  if (operation._tag === "Deliver") return yield* new JobError({ reason: "Denied" })

  const limits = yield* policy(tx, app)
  const now = yield* Clock.currentTimeMillis
  const definitions = installation.release.manifest.jobs?.filter((job) =>
    job.capabilities?.every(
      (name) => installation.grants.includes(name)
    ) ?? true
  ) ?? []

  const permitted = Effect.fnUntraced(function*(row: Run) {
    const actor = yield* ownerOf(tx, row.principal)
    if (
      !actor || row.installationRevision !== installation.revision ||
      row.restoreGeneration !== installation.restoreGeneration
    ) return false

    if (row.checkpoint === null) return true
    if (Schema.is(ScheduleProof)(row.checkpoint)) {
      const [current] = yield* tx.select({ id: schedules.id }).from(schedules).where(and(
        eq(schedules.id, row.checkpoint.schedule),
        eq(schedules.app, app),
        eq(schedules.owner, actor),
        eq(schedules.revision, row.checkpoint.revision),
        eq(schedules.installationRevision, installation.revision),
        eq(schedules.paused, false),
        eq(schedules.deleted, false)
      ))
      return !!current
    }
    if (Schema.is(TelegramProof)(row.checkpoint)) {
      if (!currentLink || !installation.grants.includes("telegram.commands")) return false
      const link = yield* currentLink(tx, actor)

      return link?.link === row.checkpoint.link
    }
    if (Schema.is(AutomationProof)(row.checkpoint)) {
      const [item] = yield* tx.select({ run: executions, rule: rules }).from(executions).innerJoin(
        rules,
        eq(rules.id, executions.rule)
      )
        .where(eq(executions.id, row.checkpoint.automation)).for("share")
      if (!item) return false
      const { run, rule } = item
      const step = rule.definition.steps[run.step]
      if (
        rule.owner !== row.principal || rule.paused || rule.revision !== run.revision ||
        run.step !== row.checkpoint.step ||
        !["waiting", "running"].includes(run.state) || run.approvedUntil !== null && run.approvedUntil <= now ||
        step?._tag !== "job" || step.app !== app || step.job !== row.job
      ) return false
      for (const [id, revision] of Object.entries(rule.pins)) {
        if (!Schema.is(InstallationId)(id)) return false
        const [pin] = yield* tx.select().from(installations).where(eq(installations.id, id)).for("share")
        if (!pin?.healthy || !pin.credential || pin.revision !== revision || pin.status !== "active") return false
      }
      return true
    }
    if (!Schema.is(ToolProof)(row.checkpoint) || !installation.grants.includes("mcp.tools")) return false
    if (row.checkpoint.write && !(yield* released(tx, row))) return false

    return yield* allowed(tx, app, actor, row.checkpoint)
  })

  if (operation._tag === "Claim") {
    if (limits.state !== "active") return null
    if (!openAt(limits, now)) return { assignments: [], next: opensAt(limits, now) }

    const busy = yield* tx.select({ job: runs.job }).from(runs).where(and(
      eq(runs.app, app),
      inArray(runs.status, ["running", "cancelling"])
    ))
    if (busy.length >= limits.concurrency) return null

    const names = definitions.filter((job) => busy.filter((run) => run.job === job.name).length < job.concurrency).map((
      job
    ) => job.name)
    if (!names.length) return null

    // A signed periodic job has one durable key per UTC window. The policy row serializes concurrent polls.
    for (const job of definitions) {
      if (!job.intervalMinutes || !names.includes(job.name)) continue
      const window = Math.floor(now / (job.intervalMinutes * 60000))
      const [principal] = yield* tx.select({ id: owner.id }).from(owner).where(isNull(owner.bootstrap))
      if (!principal) break

      yield* submitIn(
        tx,
        app,
        principal.id,
        {
          job: job.name,
          version: job.version,
          input: {},
          key: `interval:${installation.revision}:${window}`
        },
        undefined,
        undefined,
        "interval"
      ).pipe(Effect.catchTag("JobError", (error) => error.reason === "Busy" ? Effect.void : Effect.fail(error)))
    }

    const assignments: Array<typeof Lease.Encoded> = []
    const capacity = Math.min(8, operation.availability?.capacity ?? 1, limits.concurrency - busy.length)
    // An idle claim parks until the earliest next window of an interval job, not the next minute.
    let next = definitions.reduce<number | undefined>((earliest, job) => {
      if (!job.intervalMinutes) return earliest

      const period = job.intervalMinutes * 60000
      const window = Math.ceil((now + 1) / period) * period
      return earliest === undefined ? window : Math.min(earliest, window)
    }, undefined)

    // The policy lock serializes competing workers for this app. Recompute eligible names after each grant
    // so a full job cannot hide runnable work of a different kind at the head of the queue.
    for (let checked = 0; checked < 8 && assignments.length < capacity && names.length; checked++) {
      const [row] = yield* tx.select().from(runs).where(and(
        eq(runs.app, app),
        eq(runs.installationRevision, installation.revision),
        eq(runs.restoreGeneration, installation.restoreGeneration),
        inArray(runs.job, names),
        inArray(runs.status, ["waiting_capacity", "retrying"]),
        gt(runs.deadline, now)
      )).orderBy(sql`case when ${runs.due} <= ${now} then 0 else ${runs.due} end`, ...dispatchOrder)
        .limit(1).for("update", { skipLocked: true })

      if (!row) break
      if (row.due > now) {
        next = Math.min(next ?? row.due, row.due)
        break
      }

      const definition = definitions.find((job) => job.name === row.job && job.version === row.version)
      if (!definition || !Schema.is(Schema.Json)(row.input) || !(yield* permitted(row))) {
        yield* transition(tx, row, "worker", "permission changed", { status: "failed", failure: "Denied" })
        continue
      }

      busy.push({ job: row.job })
      if (busy.filter(({ job }) => job === row.job).length >= definition.concurrency) {
        names.splice(names.indexOf(row.job), 1)
      }

      yield* tx.insert(attempts).values({
        run: row.id,
        generation: row.generation,
        machine: worker,
        started: now,
        lease: Math.min(now + leaseMs, row.deadline)
      })
      yield* transition(tx, row, worker, "claimed", { status: "running" })

      const [traceId, parentSpanId] = row.originatingSpan?.split(":") ?? []
      assignments.push({
        id: row.id,
        owner: row.principal,
        installation: app,
        installationRevision: installation.revision,
        restoreGeneration: row.restoreGeneration,
        ...(Schema.is(ScheduleProof)(row.checkpoint) &&
          {
            schedule: {
              id: row.checkpoint.schedule,
              revision: row.checkpoint.revision,
              scheduledAt: row.checkpoint.scheduledAt
            }
          }),
        ...(Schema.is(ToolProof)(row.checkpoint) && { tool: row.checkpoint }),
        ...(Schema.is(TelegramProof)(row.checkpoint) &&
          { telegram: { link: row.checkpoint.link, ...(row.checkpoint.photo && { photo: true as const }) } }),
        job: row.job,
        version: row.version,
        input: row.input,
        generation: row.generation,
        deadline: row.deadline,
        traceId: traceId ?? null,
        parentSpanId: parentSpanId ?? null
      })
    }

    return { assignments, next }
  }

  const row = yield* locked(tx, operation.id)
  if (row.app !== app || row.generation !== operation.generation || row.status !== "running" || now >= row.deadline) {
    return yield* conflict
  }

  const definition = definitions.find((item) => item.name === row.job && item.version === row.version)
  if (!definition || !(yield* permitted(row))) return yield* new JobError({ reason: "Denied" })

  const lease = and(
    eq(attempts.run, row.id),
    eq(attempts.generation, row.generation),
    eq(attempts.machine, worker),
    isNull(attempts.finished),
    gt(attempts.lease, now)
  )
  const [attempt] = yield* tx.select().from(attempts).where(lease).for("update")
  if (!attempt) return yield* conflict

  if (operation._tag === "Journal") return true

  if (operation._tag === "Service") {
    if (operation.capability === "jobs.run" && row.checkpoint !== null && !Schema.is(ScheduleProof)(row.checkpoint)) {
      return yield* new JobError({ reason: "Denied" })
    }
    if (operation.capability === "events.publish" && Schema.is(AutomationProof)(row.checkpoint)) {
      return yield* new JobError({ reason: "Denied" })
    }
    if (
      !installation.grants.includes(operation.capability) ||
      !(definition.capabilities?.includes(operation.capability) ||
        definition.optionalCapabilities?.includes(operation.capability))
    ) return yield* new JobError({ reason: "Denied" })
    return true
  }

  if (operation._tag === "Renew") {
    if (attempt.lease !== null && attempt.lease - now < leaseMs / 3) {
      yield* Metric.update(Metric.counter("platform_worker_late_renewals_total"), 1)
    }

    yield* tx.update(attempts).set({ lease: Math.min(row.deadline, now + leaseMs) }).where(lease)
  } else if (operation._tag === "Complete") {
    yield* validatePayload(definition.output, operation.output)
    yield* finish(tx, row, now, "completed", 0, operation.output)
  } else {
    yield* finish(tx, row, now, "WorkerFailed", operation.retry ? definition.attempts : 0)
  }

  return true
})

/** @internal Single assignment callers use the same admission checks as the dispatcher. */
export const exchange = <E>(...args: Parameters<typeof dispatch<E>>) => {
  const [call, token, command, allowed, link] = args
  const single = command.operation._tag === "Claim" ? { ...command, operation: { _tag: "Claim" as const } } : command

  return dispatch(call, token, single, allowed, link).pipe(
    Effect.map((reply) => reply === true ? true as const : reply?.assignments[0] ?? null)
  )
}

// Reconciling runs wait for the owner, so recovery leaves them alone.
const recoverable = nonTerminal.filter((status) => status !== "reconciling")

const revokedOrExpired = (now: number) =>
  and(
    isNotNull(runs.installationRevision),
    inLiterals(runs.status, recoverable),
    or(
      isNull(installations.id),
      ne(runs.installationRevision, installations.revision),
      ne(runs.restoreGeneration, installations.restoreGeneration),
      lte(attempts.lease, now),
      lte(runs.deadline, now),
      eq(runs.status, "cancelling")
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
    .where(and(isNotNull(runs.installationRevision), inLiterals(runs.status, recoverable)))

  return Scheduler.idleUntil(open.lease, open.deadline)
})

/**
 * Recovers expired leases, closes revoked generations and releases abandoned capacity of installed-app runs. Each run
 * recovers in its own transaction. A run that fails 3 passes in a row moves to `reconciling`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const recoverInstalled = () => recoverBatch(Strikes.make(3))
