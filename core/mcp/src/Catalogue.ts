/**
 * Scoped discovery, report access and approval status without provider credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { executions, syncs } from "@envoyos/integrations/Schema"
import { snapshot } from "@envoyos/integrations/Sync"
import { SignedTools } from "@envoyos/protocol/Integrations"
import { Missing, PayloadTooLarge } from "@envoyos/sdk/Errors"
import { BindingId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, inArray } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { McpSchema } from "effect/ai"

import { Current, recheck } from "./Access.ts"
import { listTools } from "./Clients.ts"
import * as Installed from "./Installed.ts"
import { program } from "./Program.ts"
import { invocations } from "./Schema.ts"
import * as System from "./System.ts"

/**
 * Excludes stale permissions even if the client discovered a tool earlier.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const available = Effect.gen(function*() {
  const client = yield* Current

  yield* recheck(client)

  return yield* listTools(client.principal, client.id)
})

/**
 * A live delegation with the registered provider schemas.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Entry = Effect.Success<typeof available>[number]

/**
 * Refuse oversized structured responses without truncating their JSON.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const bounded = (value: unknown) => {
  const text = JSON.stringify(value)

  return Buffer.byteLength(text) > 256 * 1024 ? Effect.fail(new PayloadTooLarge()) : Effect.succeed(text)
}

/**
 * Selects published snapshots for the exact delegated slot, operation and revision among `available` entries.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reports = Effect.fnUntraced(function*(available: ReadonlyArray<Entry>) {
  const client = yield* Current

  const entries = available.filter((entry) => client.scopes.some((s) => s.app === entry.app && s.resources))
  const db = yield* Database

  if (!entries.length) return []

  const rows = yield* db.select({
    id: syncs.id,
    binding: syncs.binding,
    operation: syncs.operation,
    revision: syncs.revision,
    updated: syncs.lastSuccess
  }).from(syncs).where(
    and(eq(syncs.owner, client.principal.owner), inArray(syncs.binding, entries.map((entry) => entry.binding)))
  )

  return rows.flatMap((row) => {
    const entry = entries.find((item) =>
      item.binding === row.binding && item.revision === row.revision && item.operation === row.operation
    )

    return row.updated !== null && entry ? [{ ...row, app: entry.app, uri: "workspace://reports/" + row.id }] : []
  })
})

/**
 * Revalidate the report's current grant and session before releasing its contents.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const read = Effect.fn("Mcp.read")(function*(id: string) {
  const client = yield* Current
  const report = (yield* reports(yield* available)).find((entry) => entry.id === id)

  if (!report) return yield* new Missing()

  const pages = yield* snapshot(client.principal, report.app, id)

  yield* recheck(client)

  return yield* bounded(pages)
})

/**
 * A client can see status only for its own actions that `entries` still authorize. `resume` says how an approved one
 * continues: `receipt` through `workspace.resume`, `program` by repeating the identical program and key.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const approvals = Effect.fnUntraced(function*(entries: ReadonlyArray<Entry>) {
  const client = yield* Current
  const db = yield* Database
  const rows = yield* db.select({
    id: executions.id,
    operation: executions.operation,
    state: executions.state,
    binding: executions.binding,
    revision: executions.revision,
    source: executions.source
  }).from(executions).innerJoin(invocations, eq(invocations.trace, executions.trace))
    .where(
      and(
        eq(invocations.client, client.id),
        inArray(executions.source, ["mcp", "program"]),
        eq(executions.owner, client.principal.owner)
      )
    )
    .orderBy(desc(executions.started)).limit(50)

  return rows.filter((row) =>
    entries.some((entry) =>
      entry.risk !== "read" && entry.binding === row.binding && entry.revision === row.revision &&
      entry.operation === row.operation
    )
  ).map(({ source, ...row }) => ({ ...row, resume: source === "program" ? "program" as const : "receipt" as const }))
})

const name = Schema.NonEmptyString.check(Schema.isMaxLength(160))

const selected = { operation: name, binding: BindingId }

/**
 * Every action has a client-scoped retry key. The server supplies the pinned revision.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const action = Schema.Struct({
  key: name,
  input: Schema.JsonObject,
  cursor: Schema.optionalKey(Schema.NonEmptyString)
})

/**
 * Request contracts for the compact discovery tools.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const helpers = {
  "workspace.propose": SignedTools,
  "workspace.program": program,
  "workspace.connect": Schema.Struct({ name, status: Schema.optionalKey(Uuid) }),
  "workspace.resume": Schema.Struct({ receipt: Uuid }),
  "workspace.search": Schema.Struct({
    query: Schema.optionalKey(name),
    offset: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
  }),
  "workspace.describe": Schema.Struct(selected),
  "workspace.execute": Schema.Struct({ ...selected, ...action.fields }),
  "workspace.resources": Schema.Record(Schema.String, Schema.Never),
  "workspace.approvals": Schema.Record(Schema.String, Schema.Never)
}

const descriptions = {
  "workspace.propose": "Submit a signed tool-only release for owner review. Only granted operations can be proposed.",
  "workspace.program":
    "Run 1–8 granted calls in sequence. Each step can read a path, filter rows by equality, take a prefix and map a path. Use links to copy an earlier zero-based step into an input field. Repeat the identical program and key after approval.",
  "workspace.connect": "Request a setup link or check its status. Only the owner can grant access.",
  "workspace.resume":
    "Get the result of a call that waited for the owner's approval. Pass the receipt the call returned. It waits while the owner decides, and returns each result once.",
  "workspace.search": "Search permitted operations in pages of 20.",
  "workspace.describe": "Read input and output schemas for an operation and binding.",
  "workspace.execute": "Run a permitted operation. Resubmit the exact request after owner approval.",
  "workspace.resources": "List available report snapshots.",
  "workspace.approvals":
    "Check the calls that wait for the owner or whose result was not collected yet. Only the owner can approve changes. Collect a receipt with workspace.resume, or a program by repeating it with its key."
}

/**
 * Whether a helper serves installed-app runs as well as connected accounts.
 *
 * @internal
 */
export const collects = (name: string) => name === "workspace.resume" || name === "workspace.approvals"

const toolJson = Schema.decodeUnknownEffect(McpSchema.ToolJson)

// A JSON Schema document with its definitions under `$defs`, where its `#/$defs/` references point.
const inputJson = (document: Schema.JsonObject): Schema.JsonObject => ({
  ...Schema.is(Schema.JsonObject)(document.schema) ? document.schema : {},
  ...Schema.is(Schema.JsonObject)(document.definitions) && Object.keys(document.definitions).length
    ? { $defs: document.definitions }
    : {}
})

// The helpers' schemas never change, so they are converted once when the module loads.
const helperInputs = Object.fromEntries(
  Object.entries(helpers).map((
    [name, schema]
  ) => [name, Schema.decodeUnknownSync(McpSchema.ToolJson)(Schema.toJsonSchemaDocument(schema).schema)])
)

const directInput = inputJson(
  Schema.decodeUnknownSync(Schema.JsonObject)(
    Schema.toJsonSchemaDocument(Schema.Struct({ binding: selected.binding, ...action.fields }))
  )
)

// A direct tool advertises the operation's own input schema under `input`, so a client can call it without
// `workspace.describe` first.
const directTool = (entry: Entry) => {
  const base = directInput
  const operation = inputJson(entry.input)
  const { $defs: operationDefinitions, ...input } = operation
  const definitions = {
    ...Schema.is(Schema.JsonObject)(base.$defs) ? base.$defs : {},
    ...Schema.is(Schema.JsonObject)(operationDefinitions) ? operationDefinitions : {}
  }

  return Effect.map(
    toolJson({
      ...base,
      properties: { ...Schema.is(Schema.JsonObject)(base.properties) ? base.properties : {}, input },
      ...Object.keys(definitions).length ? { $defs: definitions } : {}
    }),
    (inputSchema) =>
      new McpSchema.Tool({
        name: entry.operation,
        description: entry.description,
        annotations: McpSchema.ToolAnnotations.make({ readOnlyHint: entry.risk === "read" }),
        inputSchema
      })
  )
}

/**
 * Operation names can repeat across bindings. Direct calls must select a binding explicitly.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.gen(function*() {
  const client = yield* Current
  const entries = yield* available
  const visible = yield* Installed.visibleTo(client)
  const own = [...yield* System.discover, ...yield* Installed.describe(visible)]
  // An approved installed call hands its result over through these two.
  const asks = visible.some((tool) => tool.asks)
  const setups = client.scopes.flatMap((scope) => scope.content?.filter((name) => name.includes(".setup.")) ?? [])
  if (entries.length === 0 && !setups.length && !asks) return own

  const names = new Map(entries.map((entry) => [entry.operation, entry]))
  const tools = Object.entries(helpers).filter(([name]) =>
    name === "workspace.connect" ? setups.length > 0 : collects(name) && asks || entries.length > 0 && (
      name !== "workspace.resources" ||
      entries.some((entry) => client.scopes.some((s) => s.app === entry.app && s.resources))
    )
  )
    .map(([name]) =>
      new McpSchema.Tool({
        name,
        description: descriptions[name as keyof typeof descriptions] +
          (name === "workspace.connect" ? " Available requests: " + setups.join(", ") : ""),
        annotations: McpSchema.ToolAnnotations.make({
          readOnlyHint: ![
            "workspace.propose",
            "workspace.program",
            "workspace.execute",
            "workspace.resume",
            "workspace.connect"
          ].includes(name)
        }),
        inputSchema: helperInputs[name]
      })
    )

  tools.push(...own)
  if (client.discovery === "dynamic") return tools

  tools.push(...yield* Effect.forEach(names.values(), directTool))

  yield* bounded(tools)

  return tools
})
