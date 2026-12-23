/**
 * Operations other apps provide to agents, used as agent tools. An agent may call one only while its app holds a
 * granted link to that operation version, the grant `apps.call` uses, and the provider still offers the version to
 * agents. Each call is a run of the provider's job under an `AgentProof`, so the provider's lease steps recheck the
 * link, and a write waits for the owner's approval.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Links from "@envoyos/applications/Links"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { CurrentTransaction, Database, type Transaction, withTransaction } from "@envoyos/database/Database"
import { type Principal, reject } from "@envoyos/integrations/Authority"
import { type Grant, OperationGrant } from "@envoyos/protocol/Agents"
import { InstallationId, type RunId } from "@envoyos/sdk/Identifiers"
import * as Await from "@envoyos/workflows/Await"
import { AgentProof, inspectIn, submitIn, validatePayload, workload } from "@envoyos/workflows/Installed"
import type { JobError } from "@envoyos/workflows/Jobs"
import { appCallStands } from "@envoyos/workflows/leases/Proofs"
import { terminal } from "@envoyos/workflows/Schema"
import { and, asc, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

/**
 * A grant of one provided operation version.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Operation = typeof OperationGrant.Type

/**
 * Whether a grant names a provided operation rather than a connected-account operation.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const isOperation = (grant: object): grant is Operation => Schema.is(OperationGrant)(grant)

/**
 * A provided-operation call the model proposed, kept in the encrypted checkpoint until a later step makes it. `key`
 * names the call within its run, so every attempt submits the same provider run.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Call = Schema.TaggedStruct("operation", {
  app: OperationGrant.fields.app,
  operation: OperationGrant.fields.operation,
  version: OperationGrant.fields.version,
  input: Schema.JsonObject,
  key: Schema.NonEmptyString.check(Schema.isMaxLength(256))
})

/**
 * The name the model sees for a provided operation: the provider's manifest id and the operation name.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const toolName = (grant: Pick<Operation, "app" | "operation">) => grant.app + "." + grant.operation

/**
 * The link, provider, provided operation and job behind a grant for the agent's `app`, or `undefined` when the app is
 * not a running installation holding `apps.call`, holds no granted link to that version, or the provider no longer
 * offers it to agents. Locks the app row and the link `FOR SHARE`.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const standing = Effect.fnUntraced(function*(tx: Transaction, app: string, grant: Operation) {
  if (!Schema.is(InstallationId)(app)) return undefined

  const [caller] = yield* tx.select().from(installations).where(eq(installations.id, app)).for("share")
  if (
    !caller?.credential || caller.restoring || caller.status !== "active" || !caller.healthy ||
    !caller.grants.includes("apps.call")
  ) return undefined

  const found = yield* Links.current(app, {
    provider: grant.app,
    kind: "operation",
    name: grant.operation,
    version: grant.version
  }).pipe(Effect.provideService(CurrentTransaction, tx))
  const operation = found?.operation
  if (!found || !operation?.audiences.includes("agents")) return undefined

  const job = found.provider.release.manifest.jobs?.find((item) => item.name === operation.job)
  if (!job) return undefined

  return { caller: app, link: found.link, provider: found.provider, operation, job }
})

/**
 * Fails with `Denied` unless every operation grant stands for the agent's `app`.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const authorize = Effect.fnUntraced(function*(tx: Transaction, app: string, grants: ReadonlyArray<Operation>) {
  for (const grant of grants) {
    if (!(yield* standing(tx, app, grant))) return yield* reject("Denied")
  }
})

/**
 * The tools behind the operation grants that stand now, each with the provider's description, risk and the job's
 * input and output schemas. Grants that no longer stand are left out.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Operations.list")(function*(app: string, grants: ReadonlyArray<Operation>) {
  if (!grants.length) return []

  const db = yield* Database

  return yield* db.transaction((tx) =>
    Effect.forEach(grants, (grant) =>
      Effect.map(standing(tx, app, grant), (found) =>
        found
          ? [{
            grant,
            name: toolName(grant),
            title: found.operation.title,
            description: found.operation.description,
            risk: found.operation.risk,
            input: found.job.input,
            output: found.job.output
          }]
          : []))
  ).pipe(Effect.map((tools) => tools.flat()))
})

/**
 * The provided operations an installed app's agents may be granted: each granted operation link of `caller` whose
 * provider offers that version to agents.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const offered = Effect.fnUntraced(function*(caller: InstallationId) {
  const tx = yield* CurrentTransaction
  const links = yield* tx.select().from(appLinks).where(and(
    eq(appLinks.caller, caller),
    eq(appLinks.kind, "operation"),
    eq(appLinks.state, "granted")
  )).orderBy(asc(appLinks.provider), asc(appLinks.name), asc(appLinks.version))

  const found = yield* Effect.forEach(links, (link) => {
    const grant = OperationGrant.make({ app: link.provider, operation: link.name, version: link.version })

    return Effect.map(standing(tx, caller, grant), (current) =>
      current
        ? [{
          ...grant,
          title: current.operation.title,
          description: current.operation.description,
          risk: current.operation.risk
        }]
        : [])
  })

  return found.flat()
})

// Stays inside one agent lease. A run still going afterwards is checked again by a later step.
const longest = 25000

/**
 * Where a call stands: the provider run and its status, and the output once it completed. `busy` means the provider
 * is at capacity and the call has no run yet.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Outcome =
  | { readonly status: "busy" }
  | { readonly status: "waiting_approval" | "running" | "failed" | "cancelled"; readonly run: RunId }
  | { readonly status: "completed"; readonly run: RunId; readonly output: Schema.Json }

/**
 * Makes the proposed call of agent run `run` from its `app`, as tool call number `step`. The grant must be among
 * `grants` and still stand. The first attempt submits the provider's job under an `AgentProof`; a later attempt with
 * the same key finds the same run. A write, a link set to `ask` or an operation that always asks starts in
 * `waiting_approval` and returns at once. Otherwise the call waits up to 25 seconds outside any transaction. The
 * output is released only after the grant is checked again and the output matches the job's schema. Fails with an
 * `IntegrationError`: `Denied` without a standing grant, and the provider's `Invalid`, `Missing` or `Conflict`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const call = Effect.fn("Operations.call")(
  function*(
    principal: Principal,
    agent: { readonly app: string; readonly run: string; readonly step: number },
    grants: ReadonlyArray<typeof Grant.Type>,
    pending: typeof Call.Type
  ) {
    const { app, run, step } = agent
    const grant = grants.find((item) =>
      isOperation(item) && item.app === pending.app && item.operation === pending.operation &&
      item.version === pending.version
    )
    if (!grant || !isOperation(grant) || !principal.apps.includes(app)) return yield* reject("Denied")

    const submitted = yield* withTransaction(Effect.gen(function*() {
      const tx = yield* CurrentTransaction
      const found = yield* standing(tx, app, grant)
      if (!found) return yield* reject("Denied")

      const proof = AgentProof.make({
        run,
        step,
        caller: found.caller,
        link: found.link.id,
        linkRevision: found.link.revision,
        operation: { name: grant.operation, version: grant.version },
        write: found.operation.risk === "write"
      })
      const { definition } = yield* workload(tx, found.provider.id, found.operation.job)

      return yield* submitIn(
        tx,
        found.provider.id,
        principal.owner,
        {
          job: definition.name,
          version: definition.version,
          key: "agent:" + pending.key,
          input: pending.input
        },
        undefined,
        proof
      )
    }))

    // The provider run must still carry this agent's proof, and the grant must stand, whenever the agent reads it.
    const answer = withTransaction(Effect.gen(function*() {
      const tx = yield* CurrentTransaction
      const found = yield* standing(tx, app, grant)
      if (!found) return yield* reject("Denied")

      const row = yield* inspectIn(tx, found.provider.id, principal.owner, submitted.id)
      if (!Schema.is(AgentProof)(row.checkpoint) || row.checkpoint.run !== run) return yield* reject("Denied")
      if (!(yield* appCallStands(tx, row, row.checkpoint))) return yield* reject("Denied")

      if (row.status === "completed") {
        yield* validatePayload(found.job.output, row.output)

        return { status: "completed" as const, run: row.id, output: row.output as Schema.Json }
      }
      if (row.status === "waiting_approval") return { status: "waiting_approval" as const, run: row.id }
      if (row.status === "cancelled" || row.status === "cancelling") {
        return { status: "cancelled" as const, run: row.id }
      }
      if (terminal.includes(row.status)) return { status: "failed" as const, run: row.id }

      return { status: "running" as const, run: row.id }
    }))

    if (submitted.status === "waiting_approval") return yield* answer

    const listener = yield* Await.listen(submitted.app)
    yield* Effect.timeoutOption(Await.settled(listener, principal.owner, submitted.id, answer), longest)

    return yield* answer
  },
  Effect.scoped,
  Effect.catchTag("JobError", (error: JobError) =>
    error.reason === "Busy"
      ? Effect.succeed({ status: "busy" } satisfies Outcome as Outcome)
      : Effect.fail(reject(error.reason === "Expired" ? "Conflict" : error.reason)))
)
