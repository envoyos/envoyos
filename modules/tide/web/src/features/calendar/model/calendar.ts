// The calendar's data in the calendar's terms: which weeks to read for the days on screen, the posts and drafts they
// hold, and the screen's search params.
import type { WeekPlan } from "@envoyos/tide-domain/plan/Plan"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { isOriginal } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { unescapeText } from "@envoyos/tide-domain/x/XPost"
import type {
  CalendarDraft,
  CalendarLink,
  CalendarPost,
  CalendarView
} from "@envoyos/tide-ui/tide/calendar/post-calendar"
import { addDays, format, isValid, parseISO, startOfDay, startOfWeek } from "date-fns"

/** The days each view shows, as the calendar draws them. */
export const DAYS_SHOWN: Readonly<Record<CalendarView, number>> = { week: 7, "3day": 3, day: 1, agenda: 14 }

const VIEWS: ReadonlyArray<CalendarView> = ["week", "3day", "day", "agenda"]

/** The screen's search params: the first day shown (`2026-12-07`) and the view, each dropped when it doesn't read. */
export interface CalendarSearch {
  readonly week?: string
  readonly view?: CalendarView
}

/** `search` as the calendar reads it: a real `YYYY-MM-DD` day and a known view, anything else left out. */
export const calendarSearch = (search: Record<string, unknown>): CalendarSearch => {
  const { view, week } = search
  const day = typeof week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(week) && isValid(parseISO(week)) ? week : null
  const known = VIEWS.find((candidate) => candidate === view)
  return { ...(day === null ? {} : { week: day }), ...(known === undefined ? {} : { view: known }) }
}

/** The first day a view shows for `date`: the week's Monday, else the day itself. */
export const firstShown = (date: Date, view: CalendarView): Date =>
  view === "week" ? startOfWeek(date, { weekStartsOn: 1 }) : startOfDay(date)

/** The weeks (each its Monday, `YYYY-MM-DD`) holding the `days` days from `first`, in order. */
export const weeksShown = (first: Date, days: number): ReadonlyArray<string> => [
  ...new Set(
    Array.from(
      { length: days },
      (_, index) => format(startOfWeek(addDays(first, index), { weekStartsOn: 1 }), "yyyy-MM-dd")
    )
  )
]

/** A week's posts as calendar blocks: scheduled ones keep their suggestion's id, posted ones without one get their own. */
export const postsOf = (plan: WeekPlan): ReadonlyArray<CalendarPost> =>
  plan.days.flatMap((day) =>
    day.posts.map((post): CalendarPost => ({
      id: post.suggestionId ?? `posted:${plan.accountId}:${post.at.epochMilliseconds}`,
      accountId: plan.accountId,
      at: post.at.epochMilliseconds,
      state: post.posted ? "posted" : "scheduled",
      // A posted one's text is X's, escaped as X sends it.
      text: post.posted ? unescapeText(post.text) : post.text,
      original: post.original
    }))
  )

/**
 * The posts planned together, each pair once: a planned post and each suggestion it is `partOf`, and an open
 * suggestion and each it links to as `partOf`.
 */
export const linksOf = (
  plans: ReadonlyArray<WeekPlan>,
  suggestions: ReadonlyArray<Suggestion>
): ReadonlyArray<CalendarLink> => {
  const pairs = [
    ...plans.flatMap((plan) =>
      plan.days.flatMap((day) =>
        day.posts.flatMap((post) =>
          post.suggestionId === null ? [] : post.partOf.map((other) => [post.suggestionId!, other] as const)
        )
      )
    ),
    ...suggestions.flatMap((suggestion) =>
      suggestion.links.flatMap((link) => link.type === "partOf" ? [[suggestion.id, link.id] as const] : [])
    )
  ]
  const seen = new Map<string, CalendarLink>()
  for (const [a, b] of pairs) {
    const key = [a, b].sort().join("|")
    if (!seen.has(key)) seen.set(key, { from: a, to: b })
  }
  return [...seen.values()]
}

/** The posts of the account's own waiting for a time: kept, not scheduled. */
export const draftsOf = (suggestions: ReadonlyArray<Suggestion>): ReadonlyArray<CalendarDraft> =>
  suggestions.flatMap((suggestion) =>
    suggestion.status === "kept" && isOriginal(suggestion.kind) && suggestion.scheduledAt === null ?
      [{
        id: suggestion.id,
        accountId: suggestion.accountId,
        text: textOf(effectiveDraft(suggestion)),
        original: true
      }] :
      []
  )

/** The times tide proposes for suggestions nobody has decided on yet: dashed ghosts on the grid. */
export const proposedOf = (suggestions: ReadonlyArray<Suggestion>): ReadonlyArray<CalendarPost> =>
  suggestions.flatMap((suggestion) =>
    suggestion.status === "proposed" && suggestion.suggestedAt !== null ?
      [{
        id: suggestion.id,
        accountId: suggestion.accountId,
        at: suggestion.suggestedAt.epochMilliseconds,
        state: "proposed" as const,
        text: textOf(effectiveDraft(suggestion)),
        original: isOriginal(suggestion.kind)
      }] :
      []
  )
