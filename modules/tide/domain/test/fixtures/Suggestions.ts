// Suggestions and their events for the domain's tests: the cycle's proposed post, changed field by field where a test
// needs it, and events of it.
import type { AccountId, DeviceId, SuggestionEventId, SuggestionId } from "@envoyos/tide-domain/Ids"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { SuggestionEvent, type SuggestionEventData } from "@envoyos/tide-domain/suggestions/Events"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"

/** The cycle's device. */
export const CYCLE: Origin = { kind: "cycle", deviceId: "device_01jf8zq3m27ab8c4d5e6f7g8h1" as DeviceId }

/** A post the cycle proposed on 11 December 2026 at 09:00 UTC, untouched by the owner. */
export const proposedPost = (fields: Partial<Suggestion> = {}): Suggestion =>
  new Suggestion({
    id: "suggestion_01jf8zq3m27ab8c4d5e6f7g8h1" as SuggestionId,
    accountId: "account_01jf8zq3m27ab8c4d5e6f7g8h1" as AccountId,
    kind: "post",
    status: "proposed",
    draft: { kind: "post", text: "Shipping beats planning." },
    yourDraft: null,
    why: null,
    priority: "today",
    targetPostId: null,
    targetAuthorId: null,
    suggestedAt: null,
    scheduledAt: null,
    expiresAt: DateTime.makeUnsafe("2026-12-18T09:00:00Z"),
    postedPostId: null,
    postedAt: null,
    match: null,
    outcome: null,
    origin: CYCLE,
    lastNote: null,
    createdAt: DateTime.makeUnsafe("2026-12-11T09:00:00Z"),
    updatedAt: DateTime.makeUnsafe("2026-12-11T09:00:00Z"),
    ...fields
  })

/** `suggestion`'s event `data` at `at` (an ISO time), by the owner unless `by` says otherwise; `n` keeps ids apart. */
export const eventOf = (
  suggestion: Suggestion,
  n: number,
  at: string,
  data: SuggestionEventData,
  by: Origin = { kind: "owner" }
) => ({
  suggestion,
  event: new SuggestionEvent({
    id: `sevent_01jf8zq3m27ab8c4d5e6f7g8${String(n).padStart(2, "0")}` as SuggestionEventId,
    suggestionId: suggestion.id,
    at: DateTime.makeUnsafe(at),
    by,
    data
  })
})
