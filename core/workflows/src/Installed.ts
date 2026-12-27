/**
 * Installed workload admission and idempotency share the platform run and history tables.
 * @stability unstable
 * @since 0.0.1
 */
import { appLinks, installations } from "@envoyos/applications/Schema"
import { sha256Base64Url, sha256Hex } from "@envoyos/crypto/Digest"
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import { submissionTrace } from "@envoyos/database/TraceContext"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { InstallationId, OperationVersion, RunId, Uuid } from "@envoyos/sdk/Identifiers"
import { Submission } from "@envoyos/sdk/Jobs"
import type { Provided } from "@envoyos/sdk/Operations"
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm"
import { Clock, Context, Effect, JsonSchema, Schema, SchemaRepresentation } from "effect"
import { isDeepStrictEqual } from "node:util"

import { approvalWindow, request as approval } from "./Approvals.ts"
import { conflict, invalid, JobError } from "./Jobs.ts"
import * as RecentlyUsed from "./RecentlyUsed.ts"
import { approvals, history, nonTerminal, runs, terminal } from "./Schema.ts"
import { current, locked, transition } from "./Transitions.ts"
import { policy } from "./WorkerPolicies.ts"

const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

/**
 * The schedule occurrence a run was submitted for. A worker receives the run only while that revision is current.
 * @internal
 */
export const ScheduleProof = Schema.TaggedStruct("ScheduleProof", {
  schedule: Uuid,
  revision: Schema.Int,
  scheduledAt: Schema.NullOr(Schema.Int)
})

/**
 * The Telegram link a command run answers, and an optional photo to fetch. A relink revokes the run.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TelegramProof = Schema.TaggedStruct("TelegramProof", {
  link: Uuid,
  photo: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(512)))
})

/**
 * The automation execution and step that submitted a run, and the provided operation that step runs.
 * @internal
 */
export const AutomationProof = Schema.TaggedStruct("AutomationProof", {
  automation: Uuid,
  step: Schema.Int,
  operation: OperationVersion
})

/**
 * The MCP client and tool that submitted a run, the provided operation behind the tool, whether the tool writes, and
 * whether the client's changes ran without asking when it called. A later switch applies to the client's next call.
 * @internal
 */
export const ToolProof = Schema.TaggedStruct("ToolProof", {
  client: Schema.String,
  tool: Schema.String,
  operation: OperationVersion,
  write: Schema.Boolean,
  changes: Schema.Literals(["allow", "ask"])
})

/**
 * Another app's call of a provided operation: the calling installation, the granted link and its revision, the
 * operation, whether it writes, and the installations already on the call chain, oldest first.
 * @internal
 */
export const AppCallProof = Schema.TaggedStruct("AppCallProof", {
  caller: InstallationId,
  link: Uuid,
  linkRevision: revision,
  operation: OperationVersion,
  write: Schema.Boolean,
  chain: Schema.Array(InstallationId).check(Schema.isMaxLength(3))
})

/**
 * The granted event link, the published event a subscribing job receives, and the call chain the event carries from
 * the run that published it, oldest first.
 * @internal
 */
export const EventProof = Schema.TaggedStruct("EventProof", {
  link: Uuid,
  linkRevision: revision,
  event: Uuid,
  chain: Schema.Array(InstallationId).check(Schema.isMaxLength(3))
})

/**
 * The Home intent the owner dispatched to a share or capture handler.
 * @internal
 */
export const IntentProof = Schema.TaggedStruct("IntentProof", { intent: Uuid })

/**
 * An agent's call of a provided operation as a tool: the agent run and its tool call number, the agent's app, the
 * link it holds to the operation and that link's revision, the operation, and whether it writes. The proof carries the
 * link, so the provider's lease steps recheck the grant without reading agent state.
 * @internal
 */
export const AgentProof = Schema.TaggedStruct("AgentProof", {
  run: Uuid,
  step: Schema.Int,
  caller: InstallationId,
  link: Uuid,
  linkRevision: revision,
  operation: OperationVersion,
  write: Schema.Boolean
})

/**
 * The provided operation Home ran for the owner, and the live widget and action when a widget ran it.
 * @internal
 */
export const HomeProof = Schema.TaggedStruct("HomeProof", {
  operation: Schema.String,
  version: revision,
  widget: Schema.optionalKey(Schema.String),
  action: Schema.optionalKey(Schema.String)
})

/**
 * Every proof an installed run can be submitted under, told apart by `_tag`. A run stored without one runs the app's
 * own work for its owner.
 * @internal
 */
export const Proof = Schema.Union([
  ScheduleProof,
  TelegramProof,
  AutomationProof,
  ToolProof,
  AppCallProof,
  EventProof,
  IntentProof,
  AgentProof,
  HomeProof
])

/**
 * A decoded run proof.
 * @internal
 */
export type Proof = typeof Proof.Type

/**
 * The call chain an event carries when `publisher` publishes it from a run under `proof`. A run another app started,
 * by a call, an agent tool call or an event, extends that chain with the publisher, so a subscriber cannot call back
 * into it and the chain's depth limit holds across events. A root run starts no chain, so a subscriber may still call
 * the publisher back.
 * @internal
 */
export const publishedChain = (
  proof: Proof | undefined,
  publisher: InstallationId
): ReadonlyArray<InstallationId> => {
  switch (proof?._tag) {
    case "AppCallProof":
    case "EventProof":
      return [...proof.chain, publisher]
    case "AgentProof":
      return [proof.caller, publisher]
    default:
      return []
  }
}

/**
 * The proof stored in a run's checkpoint, or `undefined` when the checkpoint is empty or holds none of them.
 * @internal
 */
export const proofOf = (checkpoint: unknown): Proof | undefined => Schema.is(Proof)(checkpoint) ? checkpoint : undefined

/**
 * Compiled payload guards by contract digest, for the 256 most recently used contracts. Compiling a JSON Schema costs
 * far more than hashing it.
 * @internal
 */
export const PayloadGuards = Context.Reference<RecentlyUsed.RecentlyUsed<string, (value: unknown) => boolean>>(
  "@envoyos/workflows/Installed/PayloadGuards",
  { defaultValue: () => RecentlyUsed.make(256) }
)

const guardFor = Effect.fnUntraced(function*(contract: Schema.JsonObject) {
  const guards = yield* PayloadGuards
  const key = sha256Hex(JSON.stringify(contract))
  const cached = guards.get(key)
  if (cached) return cached

  const guard = Schema.is(SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(contract)))
  guards.set(key, guard)
  return guard
})

/**
 * Returns the payload as JSON, or fails with `Invalid` when it breaks its contract or exceeds 256 KiB. The manifest
 * was validated at install, so a contract that does not compile is a defect.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const validatePayload = Effect.fnUntraced(function*(contract: Schema.JsonObject, value: unknown) {
  if (Buffer.byteLength(JSON.stringify(value) ?? "") > 262144 || !(yield* guardFor(contract))(value)) {
    return yield* invalid
  }

  // The contract is a JSON Schema, so a value that matches it is JSON.
  return value as Schema.Json
})

/**
 * The job definition of an active, healthy installation that holds `jobs.run` and every capability the job needs.
 * Locks the installation row for share.
 * @internal
 */
export const workload = Effect.fnUntraced(function*(tx: Transaction, app: string, job: string) {
  if (!Schema.is(InstallationId)(app)) return yield* new JobError({ reason: "Missing" })

  const [installation] = yield* tx.select().from(installations).where(eq(installations.id, app)).for("share")
  if (
    !installation?.credential || installation.restoring || installation.status !== "active" || !installation.healthy ||
    !installation.grants.includes("jobs.run")
  ) return yield* new JobError({ reason: "Denied" })

  const definition = installation.release.manifest.jobs?.find((item) => item.name === job)
  if (!definition) return yield* new JobError({ reason: "Missing" })
  if (definition.capabilities?.some((name) => !installation.grants.includes(name))) {
    return yield* new JobError({ reason: "Denied" })
  }

  return {
    definition,
    provides: installation.release.manifest.provides,
    revision: installation.revision,
    restoreGeneration: installation.restoreGeneration
  }
})

/**
 * Whether a run submitted under `proof` waits for the owner, given the mode of the link it was called through and the
 * provided operation it runs. A provider's `approval: "always"` asks for every caller: another app, an agent, an
 * automation step and an MCP client. Beyond that another app's call asks only when the owner set its link to `ask`,
 * since the owner granted it in review. An agent's call also asks for every write, as agent writes through connected
 * accounts do. An MCP tool that writes asks unless the owner lets that client make changes. A link or operation that
 * is gone asks. A schedule, a Telegram command and an event delivery run the app's own job, and a Home action or
 * intent is the owner's own request, so none of them asks.
 * @internal
 */
export const approvalRequired = (
  proof: Proof | undefined,
  mode: string | undefined,
  provided: Provided | undefined
): boolean => {
  if (!proof) return false

  const always = provided === undefined || provided.approval === "always"
  switch (proof._tag) {
    case "AppCallProof":
      return always || mode !== "allow"
    case "AgentProof":
      return always || mode !== "allow" || proof.write
    case "AutomationProof":
      return always
    case "ToolProof":
      return always || proof.write && proof.changes !== "allow"
    case "ScheduleProof":
    case "TelegramProof":
    case "EventProof":
    case "HomeProof":
    case "IntentProof":
      return false
  }
}

/**
 * Reads what `approvalRequired` needs for `proof` and answers it against the release's `provides`.
 * @internal
 */
export const asksOwner = Effect.fnUntraced(function*(
  tx: Transaction,
  provides: ReadonlyArray<Provided> | undefined,
  proof: Proof | undefined
) {
  if (!proof || !("operation" in proof) || proof._tag === "HomeProof") {
    return approvalRequired(proof, undefined, undefined)
  }

  const { name, version } = proof.operation
  const provided = provides?.find((item) => item.name === name && item.version === version)
  const [link] = "link" in proof
    ? yield* tx.select({ mode: appLinks.mode }).from(appLinks).where(eq(appLinks.id, proof.link))
    : []

  return approvalRequired(proof, link?.mode, provided)
})

/**
 * Derives the receipt key Core stores for an installed-app idempotency key, so a restored outbox can be compared.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const installedKey = (key: string) => sha256Base64Url("installed:" + key)

/**
 * Enqueue work in the transaction that records a subscription, interaction or schedule.
 * Reusing a key with a different input or release is a conflict.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submitIn = Effect.fn("Jobs.submitIn")(function*(
  tx: Transaction,
  app: string,
  principal: string,
  request: typeof Submission.Type,
  parent?: RunId,
  proof?: Proof,
  source?: "interval",
  expiresAt?: number
) {
  if (!Schema.is(Submission)(request)) return yield* invalid

  const { job, version, input } = request
  const { definition, provides, revision, restoreGeneration } = yield* workload(tx, app, job)
  if ((source === "interval") !== (definition.intervalMinutes !== undefined)) {
    return yield* new JobError({ reason: "Denied" })
  }
  if (definition.recurring && proof?._tag !== "ScheduleProof") return yield* new JobError({ reason: "Denied" })
  if (version !== definition.version) return yield* conflict

  const actor = yield* ownerOf(tx, principal)
  if (!actor) return yield* new JobError({ reason: "Denied" })

  yield* validatePayload(definition.input, input)

  const key = proof?._tag === "ScheduleProof" ? sha256Base64Url("scheduled:" + request.key) : installedKey(request.key)
  const digest = sha256Base64Url(JSON.stringify([version, input, parent, proof]))
  const limits = yield* policy(tx, app)
  const [prior] = yield* tx.select().from(runs).where(and(
    eq(runs.app, app),
    eq(runs.principal, actor),
    eq(runs.job, job),
    eq(runs.key, key)
  ))

  if (prior) {
    if (
      // A signed interval already issued in this UTC window stays consumed across an app restore.
      (prior.restoreGeneration !== restoreGeneration && source !== "interval") ||
      prior.installationRevision !== revision ||
      prior.version !== version || prior.parent !== (parent ?? null)
      || !isDeepStrictEqual(prior.checkpoint, proof ?? null) || !isDeepStrictEqual(prior.input, input)
    ) return yield* conflict
    return prior
  }

  // A stopped or draining worker takes new work again once the owner resumes it, so the caller may retry.
  if (limits.state === "stopped" || limits.state === "draining") return yield* new JobError({ reason: "Busy" })

  const [pending] = yield* tx.select({ total: count() }).from(runs)
    .where(and(eq(runs.app, app), inLiterals(runs.status, nonTerminal)))
  if (pending.total >= limits.capacity) return yield* new JobError({ reason: "Busy" })

  const asks = yield* asksOwner(tx, provides, proof)
  const now = yield* Clock.currentTimeMillis
  const [row] = yield* tx.insert(runs).values({
    app,
    principal: actor,
    job,
    version,
    key,
    input,
    digest,
    parent: parent ?? null,
    installationRevision: revision,
    restoreGeneration,
    checkpoint: proof ?? null,
    status: asks ? "waiting_approval" : "waiting_capacity",
    originatingSpan: yield* submissionTrace,
    created: now,
    updated: now,
    due: now,
    deadline: Math.min(now + (asks ? approvalWindow : definition.timeout), expiresAt ?? Infinity)
  }).returning()

  yield* tx.insert(history).values({
    run: row.id,
    sequence: 0,
    at: now,
    state: row.status,
    actor,
    detail: "accepted",
    progress: 0
  })

  if (asks) yield* approval(tx, row)

  return row
})

/**
 * Recheck the owner, installation and release before reserving queue capacity.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submit = Effect.fn("Jobs.submit")(
  function*(app: string, principal: string, request: typeof Submission.Type, proof?: typeof ToolProof.Type) {
    return yield* (yield* Database).transaction((tx) => submitIn(tx, app, principal, request, undefined, proof))
  }
)

// A run is visible to the installation and owner that submitted it under the installation's current release.
const owned = Effect.fnUntraced(function*(
  tx: Transaction,
  app: string,
  principal: string,
  id: string,
  read: typeof current
) {
  if (!Schema.is(RunId)(id)) return yield* invalid

  const row = yield* read(tx, id)
  if (row.app !== app || row.principal !== principal || row.installationRevision === null) {
    return yield* new JobError({ reason: "Missing" })
  }

  const { revision, restoreGeneration } = yield* workload(tx, app, row.job)
  if (restoreGeneration !== row.restoreGeneration || revision !== row.installationRevision) return yield* conflict

  return row
})

/**
 * Reads an owned run inside the caller's transaction without a row lock, so an inspection never blocks the worker
 * that holds it.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspectIn = (tx: Transaction, app: string, principal: string, id: string) =>
  owned(tx, app, principal, id, current)

/**
 * Return only a run owned by this installation and submitting owner.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fn("Jobs.inspect")(function*(app: string, principal: string, id: string) {
  return yield* (yield* Database).transaction((tx) => inspectIn(tx, app, principal, id))
})

/**
 * Cancels an owned run inside the caller's transaction, with every run it started. A running run moves to
 * `cancelling` and stops at its next renewal. A finished or reconciling run is left alone or refused.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancelIn = Effect.fnUntraced(function*(tx: Transaction, app: string, principal: string, id: string) {
  const row = yield* owned(tx, app, principal, id, locked)
  if (row.status === "reconciling") return yield* conflict
  if (terminal.includes(row.status) || row.status === "cancelling") return

  yield* transition(tx, row, principal, "cancel requested", {
    status: row.status === "running" ? "cancelling" : "cancelled"
  })
  yield* cancelCalls(tx, [row.id], principal)
})

/**
 * Cancels every unfinished run that the runs `callers` started, such as the provider runs their `apps.call` requests
 * submitted, and the runs those started in turn. A queued run is cancelled at once and a running one moves to
 * `cancelling`. A reconciling run is left for the owner to resolve.
 * @internal
 */
export const cancelCalls = Effect.fnUntraced(
  function*(tx: Transaction, callers: ReadonlyArray<RunId>, actor: string) {
    let parents = callers

    while (parents.length) {
      const children = yield* tx.select().from(runs).where(and(
        inArray(runs.parent, parents),
        inLiterals(runs.status, nonTerminal)
      )).orderBy(runs.id).for("update")

      for (const child of children) {
        if (child.status === "reconciling" || child.status === "cancelling") continue

        yield* transition(tx, child, actor, "caller cancelled", {
          status: child.status === "running" ? "cancelling" : "cancelled"
        })
      }

      parents = children.map((child) => child.id)
    }
  }
)

/**
 * Cancels the unfinished runs `ids` and every run they started, as {@link cancelCalls} does. An agent cancels the
 * provider runs its tool calls submitted with it.
 * @internal
 */
export const cancelRuns = Effect.fnUntraced(function*(tx: Transaction, ids: ReadonlyArray<RunId>, actor: string) {
  const rows = ids.length
    ? yield* tx.select().from(runs).where(and(inArray(runs.id, ids), inLiterals(runs.status, nonTerminal)))
      .orderBy(runs.id).for("update")
    : []

  for (const row of rows) {
    if (row.status === "reconciling" || row.status === "cancelling") continue

    yield* transition(tx, row, actor, "cancel requested", {
      status: row.status === "running" ? "cancelling" : "cancelled"
    })
  }

  yield* cancelCalls(tx, rows.map((row) => row.id), actor)
})

/**
 * Withdraws the runs submitted under the app link `link` that have not started: it expires their pending approvals
 * and cancels them with every run they started. A revoked link withdraws all of them. A link switched to `ask` or
 * paused passes `waiting: false`, which keeps the runs already waiting for the owner. A started run is refused at its
 * next lease step instead.
 * @internal
 */
export const withdrawLinked = Effect.fnUntraced(function*(
  tx: Transaction,
  link: string,
  waiting: boolean,
  actor: string
) {
  const statuses: Array<typeof runs.$inferSelect.status> = waiting
    ? ["queued", "waiting_capacity", "waiting_approval"]
    : ["queued", "waiting_capacity"]
  const rows = yield* tx.select({ id: runs.id }).from(runs).where(and(
    sql`${runs.checkpoint}->>'_tag' in ('AppCallProof', 'EventProof', 'AgentProof')`,
    sql`${runs.checkpoint}->>'link' = ${link}`,
    inArray(runs.status, statuses)
  ))
  if (!rows.length) return

  const ids = rows.map((row) => row.id)
  yield* tx.update(approvals).set({ expires: yield* Clock.currentTimeMillis }).where(
    and(inArray(approvals.run, ids), isNull(approvals.decision))
  )
  yield* cancelRuns(tx, ids, actor)
})

/**
 * Stop a queued run or withhold renewal of the active generation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancel = Effect.fn("Jobs.cancel")(function*(app: string, principal: string, id: string) {
  yield* (yield* Database).transaction((tx) => cancelIn(tx, app, principal, id))
})
