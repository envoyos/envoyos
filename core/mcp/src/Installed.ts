/**
 * Installed tools run only on the owning release's worker. Recheck immutable client scopes on each lease.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { blocked } from "@envoyos/database/Capabilities"
import { Database, type Transaction } from "@envoyos/database/Database"
import { Conflict } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import * as Jobs from "@envoyos/workflows/Installed"
import { and, eq, gt, isNotNull, isNull } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { McpSchema } from "effect/ai"
import { randomUUID } from "node:crypto"

import { Current, recheck } from "./Access.ts"
import { clients } from "./Schema.ts"

/** @internal */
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
    return (manifest.tools ?? []).flatMap((tool) => {
      const job = manifest.jobs?.find((j) => j.name === tool.job)
      if (!job || job.capabilities?.some((cap) => !grants.includes(cap))) return []
      return [{
        app: id,
        revision,
        name: slug + "." + tool.name,
        kind: "Tool" as const,
        access: tool.risk,
        description: tool.description,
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

/** @internal */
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

    if (!client || (yield* blocked(tx, "mcp", [app]))) return false
    return (yield* catalogue(tx)).some((entry) =>
      entry.app === app && entry.name === proof.tool &&
      (entry.access === "write") === proof.write && permits(client.scopes, entry)
    )
  }
)

/** @internal */
export const visible = Effect.gen(function*() {
  const client = yield* Current
  if (!client.scopes.some((s) => s.revision !== undefined)) return []
  yield* recheck(client)
  const db = yield* Database
  return (yield* db.transaction(catalogue)).filter((entry) => entry.kind === "Tool").filter((entry) =>
    permits(client.scopes, entry)
  )
})

/** @internal */
export const discover = Effect.gen(function*() {
  const tools = yield* visible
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

/** @internal */
export const invoke = Effect.fn("Mcp.installed")(
  function*(
    entry: Effect.Success<typeof visible>[number],
    payload: Readonly<Record<string, unknown>>,
    settle: (state: string) => void
  ) {
    const client = yield* Current
    const input = yield* Schema.decodeUnknownEffect(Schema.JsonObject)(payload)
    yield* recheck(client)
    const owner = client.principal.owner
    const run = yield* Jobs.submit(
      entry.app,
      owner,
      { key: "tool." + randomUUID(), job: entry.job.name, version: entry.job.version, input },
      { client: client.id, tool: entry.name, write: entry.access === "write" }
    )

    return yield* Effect.gen(function*() {
      while (true) {
        yield* recheck(client)
        const row = yield* Jobs.inspect(entry.app, owner, run.id)
        if (row.status === "completed") {
          settle("returned")
          yield* Jobs.validatePayload(entry.job.output, row.output)
          yield* recheck(client)
          return yield* Schema.decodeUnknownEffect(Schema.JsonObject)(row.output)
        }
        if (["timed_out", "failed", "cancelled", "cancelling"].includes(row.status)) {
          settle(row.status === "cancelling" ? "cancelled" : row.status)

          return yield* new Conflict()
        }

        yield* Effect.sleep("300 millis")
      }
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
  }
)
