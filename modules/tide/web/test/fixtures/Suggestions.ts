// A suggestion to build tests from: a proposed post with every field set, changed by what each test names.
import { AccountId, SuggestionId } from "@envoyos/tide-domain/Ids"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"

export const SUGGESTION_ID = SuggestionId.make("suggestion_01jf8zq3m27ab8c4d5e6f7g8h1")
export const OTHER_SUGGESTION_ID = SuggestionId.make("suggestion_01jf8zq3m27ab8c4d5e6f7g8h2")

export const suggestionOf = (fields: Partial<Suggestion> = {}): Suggestion =>
  new Suggestion({
    id: SUGGESTION_ID,
    accountId: AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1"),
    kind: "post",
    status: "proposed",
    draft: { kind: "post", text: "Typed errors are documentation." },
    yourDraft: null,
    why: null,
    priority: "today",
    targetPostId: null,
    targetAuthorId: null,
    suggestedAt: null,
    scheduledAt: null,
    expiresAt: DateTime.makeUnsafe("2026-12-17T10:00:00Z"),
    postedPostId: null,
    postedAt: null,
    match: null,
    outcome: null,
    origin: { kind: "server", reason: "test" },
    lastNote: null,
    createdAt: DateTime.makeUnsafe("2026-12-10T10:00:00Z"),
    updatedAt: DateTime.makeUnsafe("2026-12-10T10:00:00Z"),
    ...fields
  })
