/**
 * Forwards one app's call of another app's provided operation as a run of the provider's job. The caller's grant is
 * checked where the call enters, on every lease step of the provider run, and once more before the output is released.
 * @stability unstable
 * @since 0.0.1
 */
import * as Links from "@envoyos/applications/Links"
import type { Installation } from "@envoyos/applications/Registry"
import { appLinks } from "@envoyos/applications/Schema"
import { contract, installed, offers, providers, type Target } from "@envoyos/applications/Uses"
import { CurrentTransaction, withTransaction } from "@envoyos/database/Database"
import type { InstallationId, OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { AppCall, AppCallReply, CallTarget, parseCallTarget } from "@envoyos/sdk/Operations"
import * as Await from "@envoyos/workflows/Await"
import {
  AgentProof,
  AppCallProof,
  cancelIn,
  EventProof,
  inspectIn,
  submitIn,
  validatePayload,
  workload
} from "@envoyos/workflows/Installed"
import type { JobError } from "@envoyos/workflows/Jobs"
import { appCallStands } from "@envoyos/workflows/leases/Proofs"
import { type Run, runs } from "@envoyos/workflows/Schema"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

/**
 * The run that made a call from a worker lease, so the provider run records it as its parent and extends its chain.
 * @internal
 */
export interface Origin {
  readonly run: RunId
  readonly checkpoint: unknown
}

// Stays inside the 30 s socket idle window the installed session relies on.
const longest = 25000

/**
 * How a caller sees a run: whether it is still going, waits for the owner, or has ended.
 * @internal
 */
export const callStatus = (row: Run): AppCallReply["status"] => {
  switch (row.status) {
    case "completed":
      return "succeeded"
    case "failed":
    case "timed_out":
      return "failed"
    case "cancelled":
    case "cancelling":
      return "cancelled"
    case "waiting_approval":
      return "waiting_approval"
    default:
      return "running"
  }
}

const denied = () => new ServiceError({ reason: "Denied" })

// Without a usable grant, says why without telling an app that holds no grant whether the provider is installed.
const refusal = Effect.fnUntraced(function*(caller: InstallationId, target: Target) {
  const tx = yield* CurrentTransaction

  const [granted] = yield* tx.select({ id: appLinks.id }).from(appLinks).where(and(
    eq(appLinks.caller, caller),
    eq(appLinks.provider, target.provider),
    eq(appLinks.kind, "operation"),
    eq(appLinks.name, target.name),
    eq(appLinks.version, target.version),
    eq(appLinks.state, "granted")
  ))
  if (!granted) return yield* denied()

  const provider = (yield* providers([target.provider])).get(target.provider)
  if (!installed(provider) || !offers(provider.release.manifest, target)) {
    return yield* new ServiceError({ reason: "Missing" })
  }
  if (provider.status !== "active" || !provider.healthy || provider.restoring) {
    return yield* new ServiceError({ reason: "Unavailable" })
  }

  return yield* denied()
})

const submitted = Effect.fnUntraced(function*(
  caller: Installation,
  owner: OwnerId,
  target: Target,
  command: Extract<AppCall, { readonly action: "call" }>,
  chain: ReadonlyArray<InstallationId>,
  origin: Origin | undefined
) {
  const tx = yield* CurrentTransaction

  const found = yield* Links.current(caller.id, target)
  if (!found?.operation) return yield* refusal(caller.id, target)

  const { link, provider, operation } = found
  if (chain.includes(provider.id)) return yield* denied()
  if (command.contract !== undefined && command.contract !== contract(provider.release.manifest, link)) {
    return yield* new ServiceError({ reason: "Conflict" })
  }

  const proof = AppCallProof.make({
    caller: caller.id,
    link: link.id,
    linkRevision: link.revision,
    operation: { name: operation.name, version: operation.version },
    write: operation.risk === "write",
    chain: [...chain]
  })
  if (!(yield* appCallStands(tx, { app: provider.id, job: operation.job }, proof))) return yield* denied()

  const { definition } = yield* workload(tx, provider.id, operation.job)
  const request = {
    job: definition.name,
    version: definition.version,
    key: "app:" + caller.id + ":" + command.key,
    input: command.input
  }

  return yield* submitIn(tx, provider.id, owner, request, origin?.run, proof)
})

// The caller's view of a run it started for `target`. The grant must still stand, and an output must match the signed
// schema.
const answer = Effect.fnUntraced(function*(
  caller: InstallationId,
  owner: OwnerId,
  target: Target,
  id: RunId,
  cancel = false
) {
  const tx = yield* CurrentTransaction

  const [found] = yield* tx.select({ app: runs.app, job: runs.job, checkpoint: runs.checkpoint }).from(runs).where(
    eq(runs.id, id)
  )
  const proof = Schema.is(AppCallProof)(found?.checkpoint) ? found.checkpoint : undefined
  // The link names the provider by manifest id, so it says which target the run was called for.
  const [link] = proof
    ? yield* tx.select({ provider: appLinks.provider }).from(appLinks).where(eq(appLinks.id, proof.link))
    : []
  if (
    !found || !proof || proof.caller !== caller || link?.provider !== target.provider ||
    proof.operation.name !== target.name || proof.operation.version !== target.version
  ) return yield* new ServiceError({ reason: "Missing" })
  if (!(yield* appCallStands(tx, found, proof))) return yield* denied()

  if (cancel) yield* cancelIn(tx, found.app, owner, id)

  const row = yield* inspectIn(tx, found.app, owner, id)
  const state = callStatus(row)
  if (state !== "succeeded") return AppCallReply.make({ run: row.id, status: state })

  const { definition } = yield* workload(tx, row.app, row.job)
  yield* validatePayload(definition.output, row.output)

  return AppCallReply.make({
    run: row.id,
    status: state,
    output: yield* Schema.decodeUnknownEffect(Schema.JsonObject)(row.output)
  })
})

/**
 * Runs one `apps.call` request of `caller` for its owner. `call` submits the provider's operation once per key and
 * waits outside any transaction for up to `waitMs`, 25 s at most, answering `running` when the run is still going.
 * `inspect` and `cancel` act only on runs this caller started for the same target. A call from a worker lease passes
 * its run as `origin`: the chain of callers, which an event subscriber run inherits from the event, grows by one and
 * may hold three apps, none of them the provider. The backend session starts a new chain. Fails with
 * a `ServiceError`: `Denied` without a standing grant, `Missing` for an unknown operation or run, `Conflict` for a
 * changed version, a contract other than the one the caller was built against or a reused key, `Limited` while the
 * provider is at capacity and `Invalid` for a malformed request or output.
 * @internal
 */
export const call = Effect.fn("Apps.call")(
  function*(caller: Installation, owner: OwnerId, resource: string, payload: Schema.Json, origin?: Origin) {
    const command = yield* Schema.decodeUnknownEffect(AppCall, { onExcessProperty: "error" })(payload)
    if (!caller.grants.includes("apps.call")) return yield* denied()

    const target = {
      ...parseCallTarget(yield* Schema.decodeUnknownEffect(CallTarget)(resource)),
      kind: "operation" as const
    }

    if (command.action !== "call") {
      return yield* withTransaction(answer(caller.id, owner, target, command.run, command.action === "cancel"))
    }

    // A provider run an agent started counts the agent's app as the first caller, so it cannot call that app back.
    const before = Schema.is(AppCallProof)(origin?.checkpoint) || Schema.is(EventProof)(origin?.checkpoint)
      ? origin.checkpoint.chain
      : Schema.is(AgentProof)(origin?.checkpoint)
      ? [origin.checkpoint.caller]
      : []
    const chain = [...before, caller.id]
    if (chain.length > 3) return yield* denied()

    const row = yield* withTransaction(submitted(caller, owner, target, command, chain, origin))
    const wait = Math.min(command.waitMs ?? longest, longest)

    if (wait > 0) {
      const listener = yield* Await.listen(row.app)
      const recheck = withTransaction(answer(caller.id, owner, target, row.id))

      yield* Effect.timeoutOption(Await.settled(listener, owner, row.id, recheck), wait)
    }

    return yield* withTransaction(answer(caller.id, owner, target, row.id))
  },
  Effect.scoped,
  Effect.catchTag("SchemaError", () => Effect.fail(new ServiceError({ reason: "Invalid" }))),
  Effect.catchTag("JobError", (error: JobError) =>
    Effect.fail(
      new ServiceError({
        reason: error.reason === "Busy" ? "Limited" : error.reason === "Expired" ? "Conflict" : error.reason
      })
    ))
)
