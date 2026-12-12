import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, planReactivityKey, suggestionsReactivityKey, TideApiClient } from "../lib/api/client.ts"
import { afterMove, type SuggestionMove } from "../lib/suggestionMoves.ts"
import { scopedAccountsAtom } from "./accounts.ts"

/**
 * An account's open suggestions (proposed, kept or scheduled), newest first, the first 100. A move shows in
 * it at once and is rolled back if the server refuses it.
 */
export const openSuggestionsAtom = Atom.family((account: AccountId) =>
  Atom.optimistic(
    TideApiClient.query("suggestions", "list", {
      query: { account, status: "proposed,kept,scheduled", pageSize: 100 },
      reactivityKeys: [suggestionsReactivityKey, liveReactivityKey]
    })
  )
)

/**
 * Moves one of an account's suggestions: the open list shows it at once, the server is told, and a refusal puts the
 * list back. Every move then reads suggestions and the plan again, so a restore or a rejected post (whose status only
 * the server knows) lands too. Succeeds with the posting limits a scheduled time breaks (advice only), and none for
 * the other moves.
 */
export const moveSuggestionAtom = Atom.family((account: AccountId) =>
  Atom.optimisticFn(openSuggestionsAtom(account), {
    reducer: (current, move: SuggestionMove) =>
      AsyncResult.map(current, (page) => ({ ...page, items: afterMove(page.items, move) })),
    fn: TideApiClient.runtime.fn(
      Effect.fnUntraced(function*(move: SuggestionMove) {
        const client = yield* TideApiClient
        const params = { id: move.id }
        switch (move._tag) {
          case "Keep":
            yield* client.suggestions.keep({ params })
            return []
          case "Schedule": {
            const scheduled = yield* client.suggestions.schedule({ params, payload: { at: move.at } })
            return scheduled.warnings
          }
          case "Unschedule":
            yield* client.suggestions.unschedule({ params })
            return []
          case "Posted":
            yield* client.suggestions.post({ params, payload: {} })
            return []
          case "ConfirmPost":
            yield* client.suggestions.confirmPost({ params, payload: { postId: move.postId } })
            return []
          case "RejectPost":
            yield* client.suggestions.rejectPost({
              params,
              payload: move.postId === null ? {} : { postId: move.postId }
            })
            return []
          case "Skip":
            yield* client.suggestions.skip({
              params,
              payload: { reasons: move.reasons, ...(move.note === undefined ? {} : { note: move.note }) }
            })
            return []
          case "Restore":
            yield* client.suggestions.restore({ params })
            return []
          case "Edit":
            yield* client.suggestions.edit({ params, payload: { draft: move.draft } })
            return []
          case "Note":
            yield* client.suggestions.note({ params, payload: { text: move.text } })
            return []
        }
      }),
      { reactivityKeys: [suggestionsReactivityKey, planReactivityKey] }
    )
  })
)

/** Every open suggestion of the accounts shown, in one list; a failure of any account's list fails it. */
export const scopedOpenSuggestionsAtom = Atom.make((get) =>
  AsyncResult.flatMap(get(scopedAccountsAtom), (accounts) =>
    AsyncResult.map(
      AsyncResult.all(accounts.map((account) => get(openSuggestionsAtom(account.id)))),
      (pages): ReadonlyArray<Suggestion> => pages.flatMap((page) => page.items)
    ))
)

/** Writes a suggestion of the user's own, such as a reply drafted from a post they read; it waits in the inbox. */
export const createSuggestionAtom = TideApiClient.mutation("suggestions", "create")
