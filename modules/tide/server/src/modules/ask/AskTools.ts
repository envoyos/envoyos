// Ask's tools: a subset of the agent's (reads, `tide_suggestions_create` and `tide_memory_write`) on the same handlers MCP
// uses, read as the run's `ToolCaller`, and `angles_show`, which only Ask has. No cycle, media or posted tools.
import { AnglesShow } from "@envoyos/tide-domain/tools/AskTools"
import { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import { ContextGet } from "@envoyos/tide-domain/tools/CycleTools"
import { MemoryList, MemoryWrite } from "@envoyos/tide-domain/tools/MemoryTools"
import {
  MentionsSince,
  PeopleGet,
  PeopleSearch,
  PeopleWaiting,
  PostsGet,
  PostsSince,
  ResultsTool,
  TrendsList
} from "@envoyos/tide-domain/tools/ReadTools"
import { SuggestionsCreate } from "@envoyos/tide-domain/tools/SuggestionTools"
import * as Toolkit from "effect/ai/Toolkit"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { References } from "../mcp/References.ts"
import { CycleHandlers } from "../mcp/tools/CycleHandlers.ts"
import { MemoryHandlers } from "../mcp/tools/MemoryHandlers.ts"
import { ReadHandlers } from "../mcp/tools/ReadHandlers.ts"
import { SuggestionHandlers } from "../mcp/tools/SuggestionHandlers.ts"

/**
 * The name of the tool whose calls become angle cards.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ANGLES_TOOL = "angles_show"

/**
 * The name of the tool whose entries become "Save this?".
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MEMORY_TOOL = "tide_memory_write"

/**
 * Ask's tools.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const AskToolkit = Toolkit.make(
  AnglesShow,
  ContextGet.addDependency(ToolCaller),
  MemoryList.addDependency(ToolCaller),
  PostsGet.addDependency(ToolCaller),
  PostsSince.addDependency(ToolCaller),
  PeopleGet.addDependency(ToolCaller),
  PeopleSearch.addDependency(ToolCaller),
  PeopleWaiting.addDependency(ToolCaller),
  MentionsSince.addDependency(ToolCaller),
  ResultsTool.addDependency(ToolCaller),
  TrendsList.addDependency(ToolCaller),
  SuggestionsCreate.addDependency(ToolCaller),
  MemoryWrite.addDependency(ToolCaller)
)

const AnglesShowLive = Toolkit.make(AnglesShow).toLayer({
  angles_show: ({ angles }) => Effect.succeed({ shown: angles.length })
})

/**
 * Ask's tools' handlers: MCP's for the shared ones, and `angles_show`'s.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const AskToolkitLive = Layer.mergeAll(
  AnglesShowLive,
  CycleHandlers,
  MemoryHandlers,
  ReadHandlers,
  SuggestionHandlers
).pipe(Layer.provide(References.layer))
