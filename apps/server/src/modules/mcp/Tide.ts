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
import { Resources } from "@envoyos/tide-server/modules/mcp/Resources"
import { ReadTools, ToolRegistrations, WriteTools } from "@envoyos/tide-server/modules/mcp/Toolkit"
import { Context, Effect, Layer, Option } from "effect"
import { McpServer } from "effect/ai"

const visible = McpServer.visibility(({ method, target }) => Effect.gen(function*() {
  const client = yield* Current

  if (client.app !== "tide" || (client.native !== "read" && client.native !== "write")) return false

  if (method.startsWith("resources/")) return client.resources
  if (method.startsWith("prompts/")) return client.prompts
  if (method.startsWith("tools/")) {
    return Object.hasOwn(ReadTools.tools, target) ||
      (client.native === "write" && Object.hasOwn(WriteTools.tools, target))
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
