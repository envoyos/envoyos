/**
 * Who calls the agent's tools, whatever surface they come from: the MCP server for the cycle agent, Ask for its runs.
 *
 * @since 0.0.1
 */
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type { UserId } from "../Ids.ts"
import type { Origin } from "../Origin.ts"

/**
 * The caller of a tool: the user whose data it reads and writes, the origin its writes carry (`cycle` over MCP,
 * `ask` in Ask), and whether the model had read text from X when it made a call, so a memory it proposes then is
 * marked as from untrusted text. MCP answers false: the cycle agent runs in the owner's own client.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ToolCaller extends Context.Service<ToolCaller, {
  readonly userId: UserId
  readonly origin: Origin
  /** Whether the turn had read text from X when the model made the call `toolCallId`. */
  readonly untrustedBefore: (toolCallId: string | undefined) => Effect.Effect<boolean>
}>()("@envoyos/tide-domain/tools/Caller/ToolCaller") {}
