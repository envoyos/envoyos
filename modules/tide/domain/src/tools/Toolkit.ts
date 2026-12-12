/**
 * The agent's tools as one record: the MCP server and, later, Ask build their toolkits from it.
 *
 * @since 0.0.1
 */
import { ContextGet, CycleFinish, CycleStart } from "./CycleTools.ts"
import { ExperimentFinish, ExperimentStart } from "./ExperimentTools.ts"
import { MediaConfirm, MediaUploadUrl } from "./MediaTools.ts"
import { MemoryList, MemoryRetire, MemoryUpdate, MemoryWrite } from "./MemoryTools.ts"
import {
  MentionsSince,
  PeopleGet,
  PeopleSearch,
  PeopleWaiting,
  PostsGet,
  PostsSince,
  ResultsTool,
  TrendsList
} from "./ReadTools.ts"
import {
  PostedConfirm,
  PostedReject,
  SuggestionsCreate,
  SuggestionsFeedback,
  SuggestionsList,
  SuggestionsUpdate,
  SuggestionsWithdraw
} from "./SuggestionTools.ts"

/**
 * Every tool by name.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const TideTools = {
  cycle_start: CycleStart,
  cycle_finish: CycleFinish,
  context_get: ContextGet,
  memory_list: MemoryList,
  memory_write: MemoryWrite,
  memory_update: MemoryUpdate,
  memory_retire: MemoryRetire,
  posts_since: PostsSince,
  posts_get: PostsGet,
  people_get: PeopleGet,
  people_search: PeopleSearch,
  people_waiting: PeopleWaiting,
  mentions_since: MentionsSince,
  trends_list: TrendsList,
  results: ResultsTool,
  suggestions_create: SuggestionsCreate,
  suggestions_update: SuggestionsUpdate,
  suggestions_withdraw: SuggestionsWithdraw,
  suggestions_list: SuggestionsList,
  suggestions_feedback: SuggestionsFeedback,
  posted_confirm: PostedConfirm,
  posted_reject: PostedReject,
  media_upload_url: MediaUploadUrl,
  media_confirm: MediaConfirm,
  experiment_start: ExperimentStart,
  experiment_finish: ExperimentFinish
} as const

/**
 * A tool's name.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ToolName = keyof typeof TideTools

/**
 * Every tool's name.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const TOOL_NAMES = Object.keys(TideTools) as ReadonlyArray<ToolName>

/**
 * The tools that write: hidden and refused for a device without the `write` scope.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const WRITE_TOOLS: ReadonlyArray<ToolName> = [
  "cycle_start",
  "cycle_finish",
  "memory_write",
  "memory_update",
  "memory_retire",
  "suggestions_create",
  "suggestions_update",
  "suggestions_withdraw",
  "posted_confirm",
  "posted_reject",
  "media_upload_url",
  "media_confirm",
  "experiment_start",
  "experiment_finish"
]
