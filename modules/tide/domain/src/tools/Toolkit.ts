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
  tide_cycle_start: CycleStart,
  tide_cycle_finish: CycleFinish,
  tide_context_get: ContextGet,
  tide_memory_list: MemoryList,
  tide_memory_write: MemoryWrite,
  tide_memory_update: MemoryUpdate,
  tide_memory_retire: MemoryRetire,
  tide_posts_since: PostsSince,
  tide_posts_get: PostsGet,
  tide_people_get: PeopleGet,
  tide_people_search: PeopleSearch,
  tide_people_waiting: PeopleWaiting,
  tide_mentions_since: MentionsSince,
  tide_trends_list: TrendsList,
  tide_results: ResultsTool,
  tide_suggestions_create: SuggestionsCreate,
  tide_suggestions_update: SuggestionsUpdate,
  tide_suggestions_withdraw: SuggestionsWithdraw,
  tide_suggestions_list: SuggestionsList,
  tide_suggestions_feedback: SuggestionsFeedback,
  tide_posted_confirm: PostedConfirm,
  tide_posted_reject: PostedReject,
  tide_media_upload_url: MediaUploadUrl,
  tide_media_confirm: MediaConfirm,
  tide_experiment_start: ExperimentStart,
  tide_experiment_finish: ExperimentFinish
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
  "tide_cycle_start",
  "tide_cycle_finish",
  "tide_memory_write",
  "tide_memory_update",
  "tide_memory_retire",
  "tide_suggestions_create",
  "tide_suggestions_update",
  "tide_suggestions_withdraw",
  "tide_posted_confirm",
  "tide_posted_reject",
  "tide_media_upload_url",
  "tide_media_confirm",
  "tide_experiment_start",
  "tide_experiment_finish"
]
