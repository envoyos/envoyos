// What the owner does to a suggestion, and how the open list looks right after, before the server answers.
import type { SuggestionId, XPostId } from "@envoyos/tide-domain/Ids"
import { type Draft, sameDraft } from "@envoyos/tide-domain/suggestions/Draft"
import { expiryWhenScheduled, type SkipReason } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import type * as DateTime from "effect/DateTime"

/**
 * A move on a suggestion: keep it for later, schedule or unschedule it, say it was posted (or confirm or reject a
 * post tide matched), skip it with why or undo the skip, save the owner's version, or leave the agent a note.
 */
export type SuggestionMove =
  | { readonly _tag: "Keep"; readonly id: SuggestionId }
  | { readonly _tag: "Schedule"; readonly id: SuggestionId; readonly at: DateTime.Utc; readonly timeZone: string }
  | { readonly _tag: "Unschedule"; readonly id: SuggestionId }
  | { readonly _tag: "Posted"; readonly id: SuggestionId }
  | { readonly _tag: "ConfirmPost"; readonly id: SuggestionId; readonly postId: XPostId }
  | { readonly _tag: "RejectPost"; readonly id: SuggestionId; readonly postId: XPostId | null }
  | {
    readonly _tag: "Skip"
    readonly id: SuggestionId
    readonly reasons: ReadonlyArray<SkipReason>
    readonly note?: string
  }
  | { readonly _tag: "Restore"; readonly id: SuggestionId }
  | { readonly _tag: "Edit"; readonly id: SuggestionId; readonly draft: Draft }
  | { readonly _tag: "Note"; readonly id: SuggestionId; readonly text: string }

/**
 * The open suggestions after `move`. Kept is `kept`; scheduled is `scheduled` at its time; unscheduled is `kept` with
 * no time; posted, a confirmed post and a skip leave the list; a rejected candidate leaves the match (the match goes
 * with the last one); an edit keeps the owner's version beside the author's; a note becomes the newest. A restore
 * changes nothing here: only the server knows the status it returns to, so the list is read again.
 */
export const afterMove = (
  suggestions: ReadonlyArray<Suggestion>,
  move: SuggestionMove
): ReadonlyArray<Suggestion> =>
  suggestions.flatMap((suggestion) => {
    if (suggestion.id !== move.id) return [suggestion]
    switch (move._tag) {
      case "Keep":
        return [new Suggestion({ ...suggestion, status: "kept" })]
      case "Schedule":
        return [
          new Suggestion({
            ...suggestion,
            status: "scheduled",
            scheduledAt: move.at,
            expiresAt: expiryWhenScheduled(suggestion.expiresAt, move.at, move.timeZone)
          })
        ]
      case "Unschedule":
        return [new Suggestion({ ...suggestion, status: "kept", scheduledAt: null })]
      case "Posted":
      case "ConfirmPost":
      case "Skip":
        return []
      case "RejectPost": {
        const left = suggestion.match?.candidates?.filter((candidate) => candidate.postId !== move.postId) ?? []
        return [
          new Suggestion({
            ...suggestion,
            match: suggestion.match === null || left.length === 0 ? null : { ...suggestion.match, candidates: left }
          })
        ]
      }
      case "Restore":
        return [suggestion]
      case "Edit":
        return [
          new Suggestion({ ...suggestion, yourDraft: sameDraft(move.draft, suggestion.draft) ? null : move.draft })
        ]
      case "Note":
        return [new Suggestion({ ...suggestion, lastNote: move.text })]
    }
  })
