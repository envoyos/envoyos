/**
 * Scope Tide registrations to the owner's immutable MCP grant.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Current } from "@envoyos/mcp/Access"
import { auditNative } from "@envoyos/mcp/Native"
import type { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import { callerContext, type McpCaller } from "@envoyos/tide-server/modules/mcp/McpCaller"
import { Prompts } from "@envoyos/tide-server/modules/mcp/Prompts"
import { Resources, skillNames } from "@envoyos/tide-server/modules/mcp/Resources"
import { ReadTools, ToolRegistrations, WriteTools } from "@envoyos/tide-server/modules/mcp/Toolkit"
import { Context, Effect, Layer, Option } from "effect"
import { McpServer } from "effect/ai"

/** @internal */
export const tideCatalogue = [
  ...[...Object.values(ReadTools.tools), ...Object.values(WriteTools.tools)].map((tool) => ({
    name: tool.name,
    kind: "Tool" as const,
    description: tool.description ?? "",
    access: Object.hasOwn(WriteTools.tools, tool.name) ? "write" as const : "read" as const
  })),
  ...skillNames.map((name) => ({
    name,
    kind: "Skill" as const,
    description: "tide://skills/" + name,
    access: "read" as const
  })),
  ...["tide_chat", "tide_weekly", "tide_cycle"].map((name) => ({
    name,
    kind: "Prompt" as const,
    description: "Tide agent prompt",
    access: "read" as const
  })),
  ...["tide://rules/safety", "tide://rules/x-algorithm", "tide://guide/kinds", "tide://accounts/{id}/context"].map((
    name
  ) => ({
    name,
    kind: "Resource" as const,
    description: "Tide reference",
    access: "read" as const
  }))
].map((item) => ({ ...item, app: "tide" }))

const visible = McpServer.visibility(({ method, target }) => Effect.gen(function*() {
  const client = yield* Current

  const scope = client.scopes.find((s) => s.app === "tide")
  if (!scope?.native) return false

  if (method.startsWith("resources/")) return scope.resources
  if (method.startsWith("prompts/")) return scope.prompts
  if (method.startsWith("tools/")) {
    if (scope.tools && !scope.tools.includes(target)) return false
    return Object.hasOwn(ReadTools.tools, target) ||
      (scope.native === "write" && Object.hasOwn(WriteTools.tools, target))
  }

  return false
}))

const caller = McpServer.middleware<{ provides: McpCaller | ToolCaller }>()(Effect.gen(function*() {
  const services = yield* Effect.context<Effect.Services<ReturnType<typeof callerContext>>>()

  return (effect) => Effect.gen(function*() {
    const client = yield* Current
    const context = yield* callerContext(client.principal.owner, client.id).pipe(Effect.provide(services))

    return yield* Effect.provideContext(effect, context)
  })
}))

const registrations = Layer.mergeAll(ToolRegistrations, Resources, Prompts).pipe(
  Layer.provide(caller.combine(visible).combine(auditNative).layer)
)

type Services = Exclude<
  Layer.Services<typeof registrations>,
  McpServer.McpServer | McpServer.McpRequest<"Requires", Current>
>

class TideMcp extends Context.Service<TideMcp, Context.Context<Services>>()("@envoyos/server/TideMcp") {}

/**
 * Capture product services only when the platform enables Tide.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const TideMcpLive = Layer.effect(TideMcp, Effect.context<Services>())

/**
 * Registrations attach to the shared registry at transport startup.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const tideRegistrations = Layer.unwrap(Effect.gen(function*() {
  const services = yield* Effect.serviceOption(TideMcp)

  return Option.isSome(services) ? registrations.pipe(Layer.provide(Layer.succeedContext(services.value))) : Layer.empty
}))
