/**
 * Fenced outbound assignments for workers authenticated by an installation credential.
 * @stability unstable
 * @since 0.0.1
 */
import { requireCredentialHeader } from "@envoyos/applications/Registry"
import type { Release } from "@envoyos/applications/Release"
import { installations, intents } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction, type Transaction } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { requiredCapability } from "@envoyos/sdk/Capability"
import { InstallationId, type OwnerId } from "@envoyos/sdk/Identifiers"
import type { Command, Lease } from "@envoyos/sdk/Jobs"
import { and, eq, gt, inArray, isNotNull, isNull, sql } from "drizzle-orm"
import { Clock, Context, Effect, Metric, Schema } from "effect"

import { dispatchOrder } from "./DispatchPolicy.ts"
import {
  AgentProof,
  AppCallProof,
  AutomationProof,
  EventProof,
  IntentProof,
  ScheduleProof,
  submitIn,
  TelegramProof,
  ToolProof,
  validatePayload
} from "./Installed.ts"
import { conflict, JobError } from "./Jobs.ts"
import { permitted } from "./leases/Proofs.ts"
import { finish } from "./leases/Settlement.ts"
import { leaseMs } from "./machines/Access.ts"
import * as RecentlyUsed from "./RecentlyUsed.ts"
import { attempts, runs } from "./Schema.ts"
import { locked, transition } from "./Transitions.ts"
import { openAt, opensAt, policy } from "./WorkerPolicies.ts"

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

/**
 * Authenticates a worker by its installation credential and returns the installation with its release. A worker
 * presenting the credential of an installation a restore is activating fails with `Restoring` and must wait.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workerCredential = Effect.fnUntraced(function*(id: string, token: string) {
  const tx = yield* CurrentTransaction

  const header = yield* requireCredentialHeader(id, token).pipe(
    Effect.catchTag("Unauthorized", (error) => Effect.gen(function*() {
      if (!Schema.is(InstallationId)(id)) return yield* error

      const [row] = yield* tx.select({ id: installations.id }).from(installations).where(and(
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
  const [{ release }] = yield* tx.select({ release: installations.release }).from(installations).where(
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
  token: string,
  command: typeof Command.Type,
  allowed: (tx: Transaction, app: string, owner: OwnerId, proof: typeof ToolProof.Type) => Effect.Effect<boolean, E>,
  currentLink?: (tx: Transaction, owner: OwnerId) => Effect.Effect<{ readonly link: string } | null, E>
) {
  const tx = yield* CurrentTransaction
  const { worker, operation, installation: app } = command
  const installation = yield* workerCredential(app, token)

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
  const handoff = { app, now, installation, allowed, currentLink }

  if (operation._tag === "Claim") {
    if (limits.state !== "active") return null
    if (!openAt(limits, now)) return { assignments: [], next: opensAt(limits, now) }

    const busy = yield* tx.select({ job: runs.job }).from(runs).where(and(
      eq(runs.app, app),
      inArray(runs.status, ["running", "cancelling"])
    ))
    if (busy.length >= limits.concurrency) return null

    const names = definitions
      .filter((job) => busy.filter((run) => run.job === job.name).length < job.concurrency)
      .map((job) => job.name)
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
      if (!definition || !Schema.is(Schema.Json)(row.input) || !(yield* permitted(tx, handoff, row))) {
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

      const caller = Schema.is(AppCallProof)(row.checkpoint) || Schema.is(AgentProof)(row.checkpoint)
        ? row.checkpoint
        : undefined
      // `permitted` just found the caller active, so its row is there.
      const [calling] = caller
        ? yield* tx.select({ release: installations.release }).from(installations).where(
          eq(installations.id, caller.caller)
        )
        : []
      const intent = Schema.is(IntentProof)(row.checkpoint) ? row.checkpoint : undefined
      // `permitted` just found the intent. Its source cascades with it, and an intent the owner captured in Home has
      // none, so the source reads as `home`.
      const [sent] = intent
        ? yield* tx.select({ action: intents.action, source: installations.release }).from(intents).leftJoin(
          installations,
          eq(installations.id, intents.source)
        ).where(eq(intents.id, intent.intent))
        : []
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
        ...(caller && calling && {
          caller: {
            installation: caller.caller,
            app: calling.release.manifest.id,
            operation: caller.operation.slice(0, caller.operation.lastIndexOf("@")),
            version: Number(caller.operation.slice(caller.operation.lastIndexOf("@") + 1))
          }
        }),
        ...(intent && (sent?.action === "share" || sent?.action === "capture") &&
          { intent: { id: intent.intent, source: sent.source?.manifest.id ?? "home", action: sent.action } }),
        ...(!caller && !Schema.is(EventProof)(row.checkpoint) && Schema.is(TelegramProof)(row.checkpoint) &&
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
  if (!definition || !(yield* permitted(tx, handoff, row))) return yield* new JobError({ reason: "Denied" })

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
    // An app's own references resolve without the grant, so the service decides that grant itself.
    if (operation.capability === "references.resolve") return true
    const capability = requiredCapability(operation.capability)
    if (
      !installation.grants.includes(capability) ||
      !(definition.capabilities?.includes(capability) || definition.optionalCapabilities?.includes(capability))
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

/**
 * Runs `dispatch` for a caller that takes one assignment per claim, with the same admission checks.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const exchange = <E>(...args: Parameters<typeof dispatch<E>>) => {
  const [token, command, allowed, link] = args
  const single = command.operation._tag === "Claim" ? { ...command, operation: { _tag: "Claim" as const } } : command

  return dispatch(token, single, allowed, link).pipe(
    Effect.map((reply) => reply === true ? true as const : reply?.assignments[0] ?? null)
  )
}
