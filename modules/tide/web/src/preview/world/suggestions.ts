// A suggestion as the world keeps it: the suggestion and its history of moves.
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import type { SuggestionEvent } from "@envoyos/tide-domain/suggestions/Events"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { previewId } from "./ids.ts"

export interface SuggestionRecord {
  readonly suggestion: Suggestion
  readonly events: ReadonlyArray<SuggestionEvent>
}

/** The agent connected over MCP, which writes some of the suggestions. */
export const AGENT_DEVICE = previewId("device", 1) as DeviceId
