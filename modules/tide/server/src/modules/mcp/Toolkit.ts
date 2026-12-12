import type * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import type * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { References } from "./References.ts"
import { CycleHandlers, CycleReads, CycleWrites } from "./tools/CycleHandlers.ts"
import { ExperimentHandlers, ExperimentWrites } from "./tools/ExperimentHandlers.ts"
import { MediaHandlers, MediaWrites } from "./tools/MediaHandlers.ts"
import { MemoryHandlers, MemoryReads, MemoryWrites } from "./tools/MemoryHandlers.ts"
import { ReadHandlers, ReadToolkit } from "./tools/ReadHandlers.ts"
import { SuggestionHandlers, SuggestionReads, SuggestionWrites } from "./tools/SuggestionHandlers.ts"

/**
 * Tools available to every native Tide client.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ReadTools = Toolkit.merge(CycleReads, MemoryReads, ReadToolkit, SuggestionReads)

/**
 * Additional tools available only to native Tide clients with write access.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const WriteTools = Toolkit.merge(CycleWrites, MemoryWrites, SuggestionWrites, MediaWrites, ExperimentWrites)

/**
 * Each tool's success as one text block of its JSON (a string as itself). Mapping the content leaves the output
 * schemas out of `tools/list`: the full models' schemas would cost the agent more than every tool's input together.
 */
const asText = <Tools extends Record<string, Tool.Any>>(toolkit: Toolkit.Toolkit<Tools>) =>
  Object.fromEntries(
    Object.values(toolkit.tools).map((tool) => {
      // Every success schema of these tools encodes without services.
      const encode = Schema.encodeSync(Schema.toCodecJson(tool.successSchema as Schema.Codec<unknown, unknown>))
      return [tool.name, (success: unknown): McpSchema.CallToolResult["content"] => {
        const encoded = encode(success)
        return [{ type: "text", text: typeof encoded === "string" ? encoded : JSON.stringify(encoded) }]
      }]
    })
  )

const Handlers = Layer.mergeAll(
  CycleHandlers,
  MemoryHandlers,
  ReadHandlers,
  SuggestionHandlers,
  MediaHandlers,
  ExperimentHandlers
).pipe(
  Layer.provide(References.layer)
)

/**
 * Both registrations, with their handlers.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ToolRegistrations = Layer.mergeAll(
  McpServer.toolkit(ReadTools, { content: asText(ReadTools) }),
  McpServer.toolkit(WriteTools, { content: asText(WriteTools) })
).pipe(Layer.provide(Handlers))
