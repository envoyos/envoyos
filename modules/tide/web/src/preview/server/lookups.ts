// Reads the mock API's handlers share: an account by id (or `NotFound`, as the server answers another user's), a page
// of a list, an account's audience by hour, what each account has captured, its originals around a time, and the
// pillars in its brief.
import { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, SuggestionId } from "@envoyos/tide-domain/Ids"
import { briefOf } from "@envoyos/tide-domain/memory/Memory"
import type { ActivitySlot } from "@envoyos/tide-domain/results/BestTimes"
import { isOriginal } from "@envoyos/tide-domain/suggestions/Kinds"
import * as Effect from "effect/Effect"
import type { PostRecord } from "../world/posts.ts"
import type { AccountRecord, World } from "../world/World.ts"

/** The account `id`, or `NotFound` when the person has none by that id. */
export const requireAccount = (world: World, id: AccountId): Effect.Effect<AccountRecord, NotFound> => {
  const record = world.accounts.find((each) => each.account.id === id)
  return record === undefined ? Effect.fail(new NotFound({ resource: "account", id })) : Effect.succeed(record)
}

/** One page of `items`: the page token is the offset of the page's first item. */
export const pageOf = <A>(
  items: ReadonlyArray<A>,
  query: { readonly pageSize?: number; readonly pageToken?: string }
): { readonly items: ReadonlyArray<A>; readonly nextPageToken: string | null } => {
  const size = query.pageSize ?? 50
  const from = Number(query.pageToken ?? 0) || 0
  return {
    items: items.slice(from, from + size),
    nextPageToken: from + size < items.length ? String(from + size) : null
  }
}

/**
 * An account's audience by hour of the week, from its number: busy mornings, lunch and evenings, quieter weekends,
 * each account a little different. Empty until anything was captured.
 */
export const heatmapOf = (record: AccountRecord): ReadonlyArray<ActivitySlot> => {
  if (record.analyticsAt === null) return []
  const shift = record.cast.n % 3
  return Array.from({ length: 7 * 24 }, (_, index) => {
    const weekday = Math.floor(index / 24)
    const hour = index % 24
    const peak = (at: number, width: number) => Math.exp(-((hour - at - shift) ** 2) / (2 * width ** 2))
    const weekend = weekday === 0 || weekday === 6 ? 0.6 : 1
    const activity = (0.08 + peak(8, 1.4) * 0.7 + peak(12.5, 1.2) * 0.55 + peak(20, 1.8)) * weekend
    return { weekday, hour, activity: Math.round(activity * 100) / 100 }
  })
}

/** Every post captured for `account`, newest first. */
export const capturedFor = (world: World, account: AccountId): ReadonlyArray<PostRecord> =>
  [...world.posts.values()]
    .filter((record) => record.seenBy.includes(account))
    .sort((a, b) => b.card.post.createdAt.epochMilliseconds - a.card.post.createdAt.epochMilliseconds)

/** `account`'s own posts, newest first. */
export const ownPosts = (world: World, account: AccountId): ReadonlyArray<PostRecord> =>
  capturedFor(world, account).filter((record) => record.own === account)

const DAY = 86_400_000

/** The times of an account's other originals within a day of `at`, scheduled or posted: what the limits weigh. */
export const originalsAround = (world: World, account: AccountId, at: number, except?: SuggestionId) => [
  ...world.suggestions.flatMap(({ suggestion }) =>
    suggestion.accountId === account && suggestion.id !== except && suggestion.status === "scheduled" &&
      isOriginal(suggestion.kind) && suggestion.scheduledAt !== null &&
      Math.abs(suggestion.scheduledAt.epochMilliseconds - at) <= DAY
      ? [suggestion.scheduledAt.epochMilliseconds]
      : []
  ),
  ...ownPosts(world, account).flatMap(({ card }) =>
    card.post.replyTo === null && Math.abs(card.post.createdAt.epochMilliseconds - at) <= DAY
      ? [card.post.createdAt.epochMilliseconds]
      : []
  )
]

/** The pillars in `account`'s brief, from the world's memory. */
export const pillarsOf = (world: World, account: AccountId): ReadonlyArray<string> =>
  briefOf(
    world.memory.map(({ entry }) => entry).filter((entry) => entry.status === "active" && entry.accountId === account)
  ).pillars
