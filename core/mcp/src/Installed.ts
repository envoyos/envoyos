/**
 * Installed tools run only on the owning release's worker. Recheck immutable client scopes on each lease.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { current } from "@envoyos/sdk/Operations"
import * as Approvals from "@envoyos/workflows/Approvals"
import * as Await from "@envoyos/workflows/Await"
import * as Jobs from "@envoyos/workflows/Installed"
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { McpSchema } from "effect/ai"
import { randomUUID } from "node:crypto"

import { Current, currentScopes, recheck } from "./Access.ts"
import { ApprovalPending, ToolFailed } from "./Invocation.ts"
import { clients } from "./Schema.ts"

/**
 * Lists every tool, resource, prompt, skill and setup request that active, healthy installations expose over MCP,
 * keeping only those their grants allow.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const catalogue = Effect.fnUntraced(function*(tx: Transaction) {
  const rows = yield* tx.select().from(installations).where(
    and(
      eq(installations.status, "active"),
      eq(installations.healthy, true),
      isNull(installations.restoring),
      isNotNull(installations.credential)
    )
  )

  const tools = rows.flatMap(({ id, revision, slug, grants, release: { manifest } }) => {
    if (!grants.includes("mcp.tools") || !grants.includes("jobs.run")) return []

    const names = new Set((manifest.provides ?? []).map((operation) => operation.name))

    return Array.from(names).flatMap((name) => {
      const tool = current(manifest.provides, name, "mcp")
      const job = tool && manifest.jobs?.find((j) => j.name === tool.job)

      if (!tool || !job || job.capabilities?.some((capability) => !grants.includes(capability))) return []

      return [{
        app: id,
        revision,
        name: slug + "." + tool.name,
        kind: "Tool" as const,
        access: tool.risk,
        description: tool.description,
        operation: { name: tool.name, version: tool.version },
        job
      }]
    })
  })
  const content = rows.flatMap(({ id: app, revision, slug, grants, release: { manifest: { mcp } } }) => {
    const base = { app, revision, access: "read" as const }

    return [
      ...(grants.includes("mcp.resources") ? mcp?.resources ?? [] : []).map((item) => ({
        ...base,
        kind: "Resource" as const,
        name: slug + ".resource." + item.name,
        description: item.description,
        item
      })),
      ...(grants.includes("mcp.prompts") ? mcp?.prompts ?? [] : []).map((item) => ({
        ...base,
        kind: "Prompt" as const,
        name: slug + ".prompt." + item.name,
        description: item.description,
        item
      })),
      ...(grants.includes("mcp.skills") ? mcp?.skills ?? [] : []).map((item) => ({
        ...base,
        kind: "Skill" as const,
        name: slug + ".skill." + item.name,
        description: item.description,
        item
      }))
    ]
  })
  const setup = rows.flatMap(({ id: app, revision, slug, grants, release: { manifest } }) =>
    grants.includes("connections.execute") && grants.includes("connections.list") ?
      (manifest.connections ?? []).map((item) => ({
        app,
        revision,
        kind: "Setup" as const,
        access: "write" as const,
        name: slug + ".setup." + item.slot,
        description: "Request owner setup for " + item.provider + ". " + item.purpose,
        item
      })) :
      []
  )

  return [...tools, ...content, ...setup]
})

const permits = (
  scopes: typeof clients.$inferSelect.scopes,
  entry: Effect.Success<ReturnType<typeof catalogue>>[number]
) =>
  entry.kind === "Tool" &&
  scopes.some((scope) =>
    scope.app === entry.app && scope.revision === entry.revision && scope.tools?.includes(entry.name) &&
    (scope.native === "write" || scope.native === "read" && entry.access === "read")
  )

/**
 * Whether an unrevoked, unexpired client of this owner may call the named installed tool with the stated write
 * access under its current scopes, which leave out a blocked application. Locks the client row for share.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const allowedTool = Effect.fnUntraced(
  function*(tx: Transaction, app: string, owner: OwnerId, proof: { client: string; tool: string; write: boolean }) {
    const now = yield* Clock.currentTimeMillis
    const [client] = yield* tx.select().from(clients).where(
      and(
        eq(clients.id, proof.client),
        eq(clients.owner, owner),
        eq(clients.revoked, false),
        gt(clients.expires, now)
      )
    ).for("share")

    if (!client) return false

    const { scopes } = yield* currentScopes(tx, client.scopes)

    return (yield* catalogue(tx)).some((entry) =>
      entry.app === app && entry.name === proof.tool &&
      (entry.access === "write") === proof.write && permits(scopes, entry)
    )
  }
)

/**
 * The installed tools this client may call, read from one catalogue. The caller rechecks the client first.
 *
 * @internal
 */
export const visibleTo = Effect.fnUntraced(function*(client: Current["Service"]) {
  if (!client.scopes.some((s) => s.revision !== undefined)) return []

  const db = yield* Database

  return (yield* db.transaction(catalogue)).filter((entry) => entry.kind === "Tool").filter((entry) =>
    permits(client.scopes, entry)
  )
})

/**
 * Lists the current client's installed tools as MCP tool definitions, with their job's input and output schemas.
 * @internal
 */
export const discover = Effect.gen(function*() {
  const tools = yield* visibleTo(yield* Current)

  return yield* Effect.forEach(tools, (entry) => Effect.gen(function*() {
    const decode = Schema.decodeUnknownEffect(McpSchema.ToolJson)

    return new McpSchema.Tool({
      name: entry.name,
      description: entry.description,
      inputSchema: yield* decode(entry.job.input),
      outputSchema: yield* decode(entry.job.output),
      annotations: McpSchema.ToolAnnotations.make({ readOnlyHint: entry.access === "read" })
    })
  }))
})

/**
 * Submits the tool's job and waits for its outcome with `Await.settled`. The caller rechecks the client first. The
 * client is rechecked every 30 seconds while the run is going and once more before the output is released. A run that
 * ends without output fails `ToolFailed`, with the job's own reason when it gave one.
 *
 * A run that waits for the owner's approval answers at once with `ApprovalPending`, which links the approval in
 * Console at `consoleOrigin`. The run stays queued, so the owner's approval still runs it.
 *
 * @internal
 */
export const invoke = Effect.fn("Mcp.installed")(
  function*(
    entry: Effect.Success<ReturnType<typeof visibleTo>>[number],
    payload: Readonly<Record<string, unknown>>,
    settle: (state: string) => void,
    consoleOrigin: string
  ) {
    const client = yield* Current
    const input = yield* Schema.decodeUnknownEffect(Schema.JsonObject)(payload)
    const owner = client.principal.owner
    const listener = yield* Await.listen(entry.app)

    const run = yield* Jobs.submit(
      entry.app,
      owner,
      { key: "tool." + randomUUID(), job: entry.job.name, version: entry.job.version, input },
      Jobs.ToolProof.make({
        client: client.id,
        tool: entry.name,
        operation: entry.operation,
        write: entry.access === "write"
      })
    )

    const outcome = yield* Effect.gen(function*() {
      const row = yield* Await.settled(listener, owner, run.id, recheck(client), [
        ...Await.settledStates,
        "waiting_approval"
      ])

      if (row.status === "waiting_approval") {
        settle("pending")

        const approval = (yield* Approvals.list(owner)).find((item) => item.run === run.id)

        return { pending: approval?.id }
      }

      if (row.status !== "completed") {
        const status = row.status === "cancelling" ? "cancelled" : row.status

        settle(status)

        return yield* new ToolFailed({
          message: status === "failed" && row.failureMessage
            ? row.failureMessage
            : status === "timed_out"
            ? "The tool run timed out."
            : status === "cancelled"
            ? "The tool run was cancelled."
            : "The tool failed."
        })
      }

      settle("returned")
      yield* Jobs.validatePayload(entry.job.output, row.output)
      yield* recheck(client)

      return { output: yield* Schema.decodeUnknownEffect(Schema.JsonObject)(row.output) }
    }).pipe(
      Effect.timeout(entry.job.timeout),
      Effect.onExit((exit) =>
        exit._tag === "Success" ?
          Effect.void :
          Jobs.cancel(entry.app, owner, run.id).pipe(
            Effect.catch(() => Effect.logWarning("Tool cancellation could not be confirmed"))
          )
      )
    )

    if ("output" in outcome) return outcome.output

    return yield* new ApprovalPending({
      approve: consoleOrigin + "/approvals" + (outcome.pending ? "?id=" + outcome.pending : "")
    })
  },
  Effect.scoped
)
