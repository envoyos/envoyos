// The calendar's data: the weeks on screen for the accounts shown, the drafts waiting for a time, and the moves the calendar makes (a time for a suggestion, or back to the tray).
import type { AccountId, SuggestionId } from "@envoyos/tide-domain/Ids"
import type { WeekPlan } from "@envoyos/tide-domain/plan/Plan"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import type {
  CalendarAccount,
  CalendarDraft,
  CalendarLink,
  CalendarPost
} from "@envoyos/tide-ui/tide/calendar/post-calendar"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { accountProfilesAtom, scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { openSuggestionsAtom } from "../../../atoms/suggestions.ts"
import {
  liveReactivityKey,
  planReactivityKey,
  suggestionsReactivityKey,
  TideApiClient
} from "../../../lib/api/client.ts"
import { draftsOf, linksOf, postsOf, proposedOf } from "../model/calendar.ts"

/** An account's week from its Monday (`2026-12-07`): scheduled and posted posts day by day. */
export const weekAtom = Atom.family((account: AccountId) =>
  Atom.family((start: string) =>
    TideApiClient.query("plan", "week", {
      query: { account, start },
      reactivityKeys: [planReactivityKey, liveReactivityKey]
    })
  )
)

/** What the calendar draws for the weeks on screen, across the accounts shown. */
export interface CalendarData {
  readonly accounts: ReadonlyArray<CalendarAccount>
  readonly posts: ReadonlyArray<CalendarPost>
  readonly drafts: ReadonlyArray<CalendarDraft>
  /** Posts planned together. */
  readonly links: ReadonlyArray<CalendarLink>
}

/**
 * The calendar for some weeks (their Mondays, joined by commas): what has loaded so far, whether anything is still
 * loading, and the reads that failed (to try again).
 */
export interface CalendarState {
  readonly data: CalendarData
  readonly loading: boolean
  readonly failed: ReadonlyArray<Atom.Atom<unknown>>
}

export const calendarAtom = Atom.family((weeks: string) =>
  Atom.make((get): CalendarState => {
    const accounts = get(scopedAccountsAtom)
    const shown = AsyncResult.isSuccess(accounts) ? accounts.value : []
    const profiles = get(accountProfilesAtom)
    let loading = !AsyncResult.isSuccess(accounts)
    const failed: Array<Atom.Atom<unknown>> = []
    const posts: Array<CalendarPost> = []
    const drafts: Array<CalendarDraft> = []
    const plans: Array<WeekPlan> = []
    const suggestions: Array<Suggestion> = []

    // Each read counts toward loading until it has an answer, and toward `failed` when it has an error
    const read = <A, E>(atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>): A | undefined => {
      const result = get(atom)
      if (AsyncResult.isSuccess(result)) return result.value
      if (AsyncResult.isFailure(result)) failed.push(atom)
      else loading = true
      return undefined
    }

    for (const account of shown) {
      for (const week of weeks.split(",")) {
        const plan = read(weekAtom(account.id)(week))
        if (plan) {
          posts.push(...postsOf(plan))
          plans.push(plan)
        }
      }
      const open = read(openSuggestionsAtom(account.id))
      if (open) {
        drafts.push(...draftsOf(open.items))
        posts.push(...proposedOf(open.items))
        suggestions.push(...open.items)
      }
    }

    return {
      data: {
        accounts: shown.map((account) => ({
          id: account.id,
          handle: account.handle,
          color: account.colour,
          avatarUrl: profiles.get(account.id)?.avatarUrl ?? null
        })),
        posts,
        drafts,
        links: linksOf(plans, suggestions)
      },
      loading,
      failed
    }
  })
)

/** A suggestion with its history: what the calendar opens. */
export const suggestionAtom = Atom.family((id: SuggestionId) =>
  TideApiClient.query("suggestions", "get", {
    params: { id },
    reactivityKeys: [suggestionsReactivityKey, liveReactivityKey]
  })
)

const CHANGED = [suggestionsReactivityKey, planReactivityKey]

/** Schedules a suggestion at `at` (epoch milliseconds): a draft from the tray, or a post moved to a new time. */
export const scheduleAtom = TideApiClient.runtime.fn(
  Effect.fnUntraced(function*(input: { readonly id: SuggestionId; readonly at: number }) {
    const client = yield* TideApiClient
    return yield* client.suggestions.schedule({
      params: { id: input.id },
      payload: { at: DateTime.makeUnsafe(input.at) }
    })
  }),
  { reactivityKeys: CHANGED }
)

/** Takes a scheduled suggestion off the calendar and back to the tray, cancelling its reminder. */
export const unscheduleAtom = TideApiClient.runtime.fn(
  Effect.fnUntraced(function*(id: SuggestionId) {
    const client = yield* TideApiClient
    return yield* client.suggestions.unschedule({ params: { id } })
  }),
  { reactivityKeys: CHANGED }
)
