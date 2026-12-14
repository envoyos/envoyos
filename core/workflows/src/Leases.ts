/**
 * Fenced outbound assignments for workers authenticated by an installation credential.
 * @stability unstable
 * @since 0.0.1
 */
import { requireCredential } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { executions, rules } from "@envoyos/events/Schema"
import type { Call } from "@envoyos/identity/Contract"
import { owner } from "@envoyos/identity/passkeys/Schema"
import type { Command } from "@envoyos/sdk/Jobs"
import { and, eq, gt, inArray, isNotNull, isNull, lte, ne, notInArray, or, sql } from "drizzle-orm"
import { Clock, Effect, Random, Schema } from "effect"

import { approved } from "./Approvals.ts"
import { dispatchOrder } from "./DispatchPolicy.ts"
import { AutomationProof, submitIn, TelegramProof, ToolProof, validatePayload } from "./Installed.ts"
import { conflict, denied } from "./Jobs.ts"
import { leaseMs } from "./machines/Access.ts"
import { attempts, type Run, runs } from "./Schema.ts"
import { locked, terminal, transition } from "./Transitions.ts"
import { policy } from "./WorkerPolicies.ts"

const finish = Effect.fnUntraced(
  function*(tx: Transaction, row: Run, now: number, reason: string, attemptLimit: number, output?: Schema.Json) {
    const failures = row.failures + 1
    const retryAt = now + Math.min(300000, 5000 * 2 ** row.failures) + (yield* Random.nextIntBetween(0, 1000))
    const status = row.status === "cancelling" ? "cancelled" : now >= row.deadline ?
      "timed_out" :
      output !== undefined ?
      "completed" :
      failures < attemptLimit && retryAt < row.deadline
      ? "retrying"
      : "failed"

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
 * Authenticate and process one poll or renewal in a short transaction. Recheck the tool grant on every handoff.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const exchange = Effect.fn("Workers.exchange")(function*<E>(
  call: Call,
  token: string,
  command: typeof Command.Type,
  allowed: (tx: Transaction, app: string, principal: string, proof: typeof ToolProof.Type) => Effect.Effect<boolean, E>,
  currentLink?: (tx: Transaction, owner: string) => Effect.Effect<{ readonly link: string } | null, E>
) {
  const { tx } = call
  const { worker, operation, installation: app } = command
  const installation = yield* requireCredential(call, app, token)

  if (
    installation.slug !== command.application || installation.release.manifest.version !== command.release ||
    !installation.grants.includes("jobs.run")
  ) return yield* denied

  const limits = yield* policy(tx, app)
  const now = yield* Clock.currentTimeMillis
  const definitions = installation.release.manifest.jobs?.filter((job) =>
    job.capabilities?.every(
      (name) => installation.grants.includes(name)
    ) ?? true
  ) ?? []

  const permitted = Effect.fnUntraced(function*(row: Run) {
    const [actor] = yield* tx.select({ id: owner.id }).from(owner).where(eq(owner.id, row.principal)).for("share")
    if (!actor || row.installationRevision !== installation.revision) return false

    if (row.checkpoint === null) return true
    if (Schema.is(TelegramProof)(row.checkpoint)) {
      if (!currentLink || !installation.grants.includes("telegram.commands")) return false
      const link = yield* currentLink(tx, row.principal)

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
        const [pin] = yield* tx.select().from(installations).where(eq(installations.id, id)).for("share")
        if (!pin?.healthy || !pin.credential || pin.revision !== revision || pin.status !== "active") return false
      }
      return true
    }
    if (!Schema.is(ToolProof)(row.checkpoint) || !installation.grants.includes("mcp.tools")) return false
    if (row.checkpoint.write && !(yield* approved(tx, row))) return false

    return yield* allowed(tx, app, row.principal, row.checkpoint)
  })

  if (operation._tag === "Claim") {
    const minute = Math.floor(now / 60000) % 1440
    const open = limits.startMinute < limits.endMinute ?
      minute >= limits.startMinute && minute < limits.endMinute :
      minute >= limits.startMinute || minute < limits.endMinute
    if (limits.state !== "active" || !open) return null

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
      const [principal] = yield* tx.select({ id: owner.id }).from(owner).limit(1)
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

    const [row] = yield* tx.select().from(runs).where(and(
      eq(runs.app, app),
      eq(runs.installationRevision, installation.revision),
      inArray(runs.job, names),
      inArray(runs.status, ["waiting_capacity", "retrying"]),
      lte(runs.due, now),
      gt(runs.deadline, now)
    )).orderBy(...dispatchOrder).limit(1).for("update", { skipLocked: true })
    if (!row) return null

    if (!(yield* permitted(row))) {
      yield* transition(tx, row, "worker", "permission changed", { status: "failed", failure: "Denied" })
      return null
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
    return {
      id: row.id,
      owner: row.principal,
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
    }
  }

  const row = yield* locked(tx, operation.id)
  if (row.app !== app || row.generation !== operation.generation || row.status !== "running" || now >= row.deadline) {
    return yield* conflict
  }

  const definition = definitions.find((item) => item.name === row.job && item.version === row.version)
  if (!definition || !(yield* permitted(row))) return yield* denied

  const lease = and(
    eq(attempts.run, row.id),
    eq(attempts.generation, row.generation),
    eq(attempts.machine, worker),
    isNull(attempts.finished),
    gt(attempts.lease, now)
  )
  const [attempt] = yield* tx.select().from(attempts).where(lease).for("update")
  if (!attempt) return yield* conflict

  if (operation._tag === "Service") {
    if (operation.capability === "events.publish" && Schema.is(AutomationProof)(row.checkpoint)) return yield* denied
    if (
      !installation.grants.includes(operation.capability) ||
      !(definition.capabilities?.includes(operation.capability) ||
        definition.optionalCapabilities?.includes(operation.capability))
    ) return yield* denied
    return true
  }

  if (operation._tag === "Renew") {
    yield* tx.update(attempts).set({ lease: Math.min(row.deadline, now + leaseMs) }).where(lease)
  } else if (operation._tag === "Complete") {
    yield* validatePayload(definition.output, operation.output)
    yield* finish(tx, row, now, "completed", 0, operation.output)
  } else {
    yield* finish(tx, row, now, "WorkerFailed", operation.retry ? definition.attempts : 0)
  }

  return true
})

/**
 * Recover expired leases, close revoked generations and release abandoned capacity.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const recoverInstalled = Effect.fn("Workers.recover")(function*() {
  const now = yield* Clock.currentTimeMillis
  const db = yield* Database

  yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.select({ row: runs, revision: installations.revision, release: installations.release })
      .from(runs).leftJoin(installations, eq(runs.app, sql<string>`${installations.id}::text`))
      .leftJoin(attempts, and(eq(attempts.run, runs.id), eq(attempts.generation, runs.generation)))
      .where(
        and(
          isNotNull(runs.installationRevision),
          notInArray(runs.status, [...terminal, "reconciling"]),
          or(
            isNull(installations.id),
            ne(runs.installationRevision, installations.revision),
            lte(attempts.lease, now),
            lte(runs.deadline, now),
            eq(runs.status, "cancelling")
          )
        )
      )
      .limit(100).for("update", { of: runs, skipLocked: true })

    for (const { row, revision, release } of rows) {
      const job = release?.manifest.jobs?.find((item) => item.name === row.job)
      const revoked = revision !== row.installationRevision
      yield* finish(
        tx,
        row,
        now,
        revoked ? "AuthorizationChanged" : row.status === "cancelling" ? "Cancelled" : "LeaseExpired",
        revoked ? 0 : job?.attempts ?? 0
      )
    }
  }))
})
