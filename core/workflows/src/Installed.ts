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
import { InstallationId, RunId, Uuid } from "@envoyos/sdk/Identifiers"
import { Submission } from "@envoyos/sdk/Jobs"
import type { Provided } from "@envoyos/sdk/Operations"
import { and, count, eq } from "drizzle-orm"
import { Clock, Context, Effect, JsonSchema, Schema, SchemaRepresentation } from "effect"
import { isDeepStrictEqual } from "node:util"

import { request as approval } from "./Approvals.ts"
import { conflict, invalid, JobError } from "./Jobs.ts"
import * as RecentlyUsed from "./RecentlyUsed.ts"
import { history, nonTerminal, runs, terminal } from "./Schema.ts"
import { current, locked, transition } from "./Transitions.ts"
import { policy } from "./WorkerPolicies.ts"

/**
 * The schedule occurrence a run was submitted for. A worker receives the run only while that revision is current.
 * @internal
 */
export const ScheduleProof = Schema.Struct({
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
export const TelegramProof = Schema.Struct({
  link: Uuid,
  photo: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(512)))
})

/**
 * The automation execution and step that submitted a run.
 * @internal
 */
export const AutomationProof = Schema.Struct({ automation: Schema.String, step: Schema.Int })

/**
 * The MCP client and tool that submitted a run, and whether the tool writes.
 * @internal
 */
export const ToolProof = Schema.Struct({ client: Schema.String, tool: Schema.String, write: Schema.Boolean })

// The cross-app proofs carry a `_tag`, because `TelegramProof` also matches any checkpoint with a UUID `link`.
const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))

/**
 * Another app's call of a provided operation: the calling installation, the granted link and its revision, the
 * operation as `<name>@<version>`, whether it writes, and the installations already on the call chain, oldest first.
 * @internal
 */
export const AppCallProof = Schema.TaggedStruct("AppCallProof", {
  caller: InstallationId,
  link: Uuid,
  linkRevision: revision,
  operation: Schema.String,
  write: Schema.Boolean,
  chain: Schema.Array(InstallationId).check(Schema.isMaxLength(3))
})

/**
 * The granted event link and the published event a subscribing job receives.
 * @internal
 */
export const EventProof = Schema.TaggedStruct("EventProof", { link: Uuid, linkRevision: revision, event: Uuid })

/**
 * The Home intent the owner dispatched to a share or capture handler.
 * @internal
 */
export const IntentProof = Schema.TaggedStruct("IntentProof", { intent: Uuid })

/**
 * An agent's call of a provided operation as a tool: the agent run and its tool call number, the agent's app, the
 * link it holds to the operation and that link's revision, the operation as `<name>@<version>`, and whether it writes.
 * The proof carries the link, so the provider's lease steps recheck the grant without reading agent state.
 * @internal
 */
export const AgentProof = Schema.TaggedStruct("AgentProof", {
  run: Uuid,
  step: Schema.Int,
  caller: InstallationId,
  link: Uuid,
  linkRevision: revision,
  operation: Schema.String,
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
 * Fails with `Invalid` for a payload that breaks its contract or exceeds 256 KiB. The manifest was validated at
 * install, so a contract that does not compile is a defect.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const validatePayload = Effect.fnUntraced(function*(contract: Schema.JsonObject, value: unknown) {
  if (Buffer.byteLength(JSON.stringify(value) ?? "") > 262144 || !(yield* guardFor(contract))(value)) {
    return yield* invalid
  }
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
 * Whether a run submitted under `proof` waits for the owner's approval. An MCP tool asks for every write. Another
 * app's call asks only when the owner set its link to `ask` or the provider marks the operation `approval: "always"`,
 * since the owner already granted it in review. An agent's call asks in those cases and for every write, as agent
 * writes through connected accounts do. A link that is gone asks.
 * @internal
 */
export const asksOwner = Effect.fnUntraced(function*(
  tx: Transaction,
  provides: ReadonlyArray<Provided> | undefined,
  proof: object | null | undefined
) {
  if (Schema.is(AgentProof)(proof)) {
    const [link] = yield* tx.select({ mode: appLinks.mode }).from(appLinks).where(eq(appLinks.id, proof.link))
    const operation = provides?.find((item) => item.name + "@" + item.version === proof.operation)

    return proof.write || link?.mode !== "allow" || operation?.approval === "always"
  }

  if (Schema.is(AppCallProof)(proof)) {
    const [link] = yield* tx.select({ mode: appLinks.mode }).from(appLinks).where(eq(appLinks.id, proof.link))
    const operation = provides?.find((item) => item.name + "@" + item.version === proof.operation)

    return link?.mode !== "allow" || operation?.approval === "always"
  }

  return !!proof && "write" in proof && proof.write === true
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
  proof?:
    | typeof ScheduleProof.Type
    | typeof ToolProof.Type
    | typeof AutomationProof.Type
    | typeof TelegramProof.Type
    | typeof HomeProof.Type
    | typeof AppCallProof.Type
    | typeof AgentProof.Type
    | typeof IntentProof.Type
    | typeof EventProof.Type,
  source?: "interval",
  expiresAt?: number
) {
  if (!Schema.is(Submission)(request)) return yield* invalid

  const { job, version, input } = request
  const { definition, provides, revision, restoreGeneration } = yield* workload(tx, app, job)
  if ((source === "interval") !== (definition.intervalMinutes !== undefined)) {
    return yield* new JobError({ reason: "Denied" })
  }
  if (definition.recurring && !Schema.is(ScheduleProof)(proof)) return yield* new JobError({ reason: "Denied" })
  if (version !== definition.version) return yield* conflict

  const actor = yield* ownerOf(tx, principal)
  if (!actor) return yield* new JobError({ reason: "Denied" })

  yield* validatePayload(definition.input, input)

  const key = Schema.is(ScheduleProof)(proof) ? sha256Base64Url("scheduled:" + request.key) : installedKey(request.key)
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

  if (limits.state === "stopped" || limits.state === "draining") return yield* new JobError({ reason: "Denied" })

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
    deadline: Math.min(now + definition.timeout, expiresAt ?? Infinity)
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
 * Cancels an owned run inside the caller's transaction. A running run moves to `cancelling` and stops at its next
 * renewal. A finished or reconciling run is left alone or refused.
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
