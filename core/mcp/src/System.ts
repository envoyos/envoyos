/**
 * EnvoyOS's own read-only tools. The server binds the reads, so this package never imports the services behind them.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Principal } from "@envoyos/integrations/Authority"
import { systemApp, type SystemTool, systemTools } from "@envoyos/protocol/Mcp"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { Context, Effect, Schema } from "effect"
import { McpSchema } from "effect/ai"

import { Current, recheck } from "./Access.ts"
import type { ToolFailed } from "./Invocation.ts"

const app = Schema.optionalKey(Telemetry.Application.annotate({ description: "An app's short name, such as tide." }))
const since = Schema.optionalKey(Telemetry.TimeWindow.annotate({ description: "How far back to read." }))

// An empty struct accepts any value, but a tool's input must be an object.
const nothing = Schema.Record(Schema.String, Schema.Never)

const inputs = {
  "system.apps": nothing,
  "system.runs": Schema.Struct({
    app,
    failed: Schema.optionalKey(Schema.Boolean.annotate({ description: "Only runs that failed or timed out." }))
  }),
  "system.logs": Schema.Struct({
    app,
    since,
    level: Schema.optionalKey(Telemetry.Level),
    query: Schema.optionalKey(
      Schema.NonEmptyString.check(Schema.isMaxLength(120)).annotate({
        description: "Text to find in the operation, outcome, reason, service or trace ID."
      })
    )
  }),
  "system.metrics": Schema.Struct({ panel: Telemetry.Panel, since }),
  "system.storage": nothing,
  "system.backups": nothing
}

/**
 * One validated read of EnvoyOS's own state for the owner.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SystemRead = {
  readonly [Name in typeof SystemTool.Type]: {
    readonly name: Name
    readonly input: typeof inputs[Name]["Type"]
    readonly principal: Principal
  }
}[typeof SystemTool.Type]

/**
 * Answers the reads behind EnvoyOS's own tools. An answer is bounded and holds no secret, request body, run input or
 * run output.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class SystemReads extends Context.Service<
  SystemReads,
  (read: SystemRead) => Effect.Effect<Schema.JsonObject, ToolFailed>
>()("@envoyos/mcp/SystemReads") {}

/**
 * EnvoyOS's own tools as the consent page lists them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const systemCatalogue = systemTools.map((tool) => ({
  app: systemApp,
  revision: 0,
  kind: "Tool" as const,
  access: "read" as const,
  ...tool
}))

// The schemas never change, so they are converted once when the module loads.
const definitions = systemTools.map(({ name, description }) =>
  new McpSchema.Tool({
    name,
    description,
    inputSchema: Schema.decodeUnknownSync(McpSchema.ToolJson)(Schema.toJsonSchemaDocument(inputs[name]).schema),
    annotations: McpSchema.ToolAnnotations.make({ readOnlyHint: true })
  })
)

/**
 * EnvoyOS's own tools the current client was granted, as MCP tool definitions.
 *
 * @internal
 */
export const discover = Effect.map(
  Current,
  (client) => definitions.filter((tool) => client.system.some((name) => name === tool.name))
)

/**
 * Runs one of EnvoyOS's own tools and checks the client again before the answer leaves. The caller has checked that
 * the client was granted `name`.
 *
 * @internal
 */
export const invoke = Effect.fn("Mcp.system")(
  function*(name: typeof SystemTool.Type, payload: Readonly<Record<string, unknown>>) {
    const client = yield* Current
    const reads = yield* SystemReads
    const input = yield* Schema.decodeUnknownEffect(inputs[name] as Schema.Codec<unknown>, {
      onExcessProperty: "error"
    })(payload)

    // `input` was decoded with the schema of `name`, which the union cannot follow.
    const answer = yield* reads({ name, input, principal: client.principal } as SystemRead)

    yield* recheck(client)

    return answer
  }
)
