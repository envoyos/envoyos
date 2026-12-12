// What Home lists: the suggestions that wait on the owner, the tabs over them, and the order they come in.
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as Schema from "effect/Schema"

/** Home's tabs: everything waiting, then by kind, then what was kept for later. */
export const HomeTab = Schema.Literals(["all", "replies", "posts", "threads", "long", "kept"])

export type HomeTab = typeof HomeTab.Type

/** Home's tabs in order, with their labels. */
export const HOME_TABS: ReadonlyArray<readonly [HomeTab, string]> = [
  ["all", "All"],
  ["replies", "Replies"],
  ["posts", "Posts"],
  ["threads", "Threads"],
  ["long", "Long form"],
  ["kept", "Kept"]
]

/** How Home orders its list: by priority (then the soonest to expire), the newest first, or the oldest first. */
export const HomeOrder = Schema.Literals(["priority", "newest", "oldest"])

export type HomeOrder = typeof HomeOrder.Type

/** Home's orders in the menu, with their labels. */
export const HOME_ORDERS: ReadonlyArray<readonly [HomeOrder, string]> = [
  ["priority", "Priority"],
  ["newest", "Newest first"],
  ["oldest", "Oldest first"]
]

type Listed = Pick<Suggestion, "kind" | "status" | "match">

/** The kind tab a kind falls under. */
export const tabOf = (kind: SuggestionKind): Exclude<HomeTab, "all" | "kept"> => {
  switch (kind) {
    case "reply":
    case "mentionReply":
      return "replies"
    case "post":
    case "quote":
      return "posts"
    case "thread":
      return "threads"
    case "article":
    case "videoIdea":
    case "visual":
      return "long"
  }
}

/** Whether tide is waiting for the owner to say which post a suggestion became: "Is this the post?" asks instead. */
export const isUnsure = (suggestion: Pick<Suggestion, "match">): boolean => suggestion.match?.confidence === "unsure"

/**
 * Whether a suggestion is in Home's list: proposed ones of every kind, and kept replies (they never go to the
 * Calendar's tray). Scheduled ones live on the Calendar; unsure matches wait in "Is this the post?".
 */
const isListed = (suggestion: Listed): boolean =>
  !isUnsure(suggestion) &&
  (suggestion.status === "proposed" ||
    (suggestion.status === "kept" && tabOf(suggestion.kind) === "replies"))

/** Whether a suggestion is in `tab`: the list's for All and each kind, every kept one for Kept. */
const isIn = (suggestion: Listed, tab: HomeTab): boolean => {
  if (tab === "kept") return suggestion.status === "kept" && !isUnsure(suggestion)
  return isListed(suggestion) && (tab === "all" || tabOf(suggestion.kind) === tab)
}

/** Whether a suggestion is still worth posting at `now`. */
export const isLive = (suggestion: Pick<Suggestion, "expiresAt">, now: number): boolean =>
  suggestion.expiresAt.epochMilliseconds > now

/** The open suggestions a tab shows, in the order given. */
export const inTab = <A extends Listed>(suggestions: ReadonlyArray<A>, tab: HomeTab): ReadonlyArray<A> =>
  suggestions.filter((suggestion) => isIn(suggestion, tab))

/** How many of the open suggestions each tab holds. */
export const countsByTab = (suggestions: ReadonlyArray<Listed>): Readonly<Record<HomeTab, number>> => {
  const counts = { all: 0, replies: 0, posts: 0, threads: 0, long: 0, kept: 0 }
  for (const tab of HOME_TABS) counts[tab[0]] = inTab(suggestions, tab[0]).length
  return counts
}

const RANK: Readonly<Record<Suggestion["priority"], number>> = { now: 0, today: 1, week: 2 }
type Ordered = Pick<Suggestion, "priority" | "createdAt" | "expiresAt">
const created = (suggestion: Ordered) => suggestion.createdAt.epochMilliseconds

/**
 * `suggestions` in `order`. Priority puts now before today before week, then the soonest to expire, then the newest;
 * newest and oldest first go by when each was suggested.
 */
export const inOrder = <A extends Ordered>(suggestions: ReadonlyArray<A>, order: HomeOrder): ReadonlyArray<A> =>
  suggestions.toSorted((a, b) => {
    if (order === "oldest") return created(a) - created(b)
    if (order === "priority") {
      const rank = RANK[a.priority] - RANK[b.priority]
      if (rank !== 0) return rank
      const expiry = a.expiresAt.epochMilliseconds - b.expiresAt.epochMilliseconds
      if (expiry !== 0) return expiry
    }
    return created(b) - created(a)
  })
