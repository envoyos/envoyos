// The library's search as it lives in the URL: the words, and each filter as a value a person can read in a link.
import { AccountId } from "@envoyos/tide-domain/Ids"
import { Surface } from "@envoyos/tide-domain/x/Surface"
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"

/** How far back posts go: posted in the last day, week, month or quarter. */
export const Since = Schema.Literals(["day", "week", "month", "quarter"])

export type Since = typeof Since.Type

export const Media = Schema.Literals(["any", "photo", "video", "gif"])

export type Media = typeof Media.Type

export const Did = Schema.Literals(["read", "opened", "liked", "replied", "bookmarked"])

export type Did = typeof Did.Type

/** The fewest likes a post needs, as the filter offers them. */
export const MinLikes = Schema.Literals([10, 100, 1000, 10000])

export type MinLikes = typeof MinLikes.Type

/** The library's search params, each left out when unset. */
export const LibrarySearch = Schema.Struct({
  q: Schema.optionalKey(Schema.String),
  account: Schema.optionalKey(AccountId),
  author: Schema.optionalKey(Schema.String),
  since: Schema.optionalKey(Since),
  media: Schema.optionalKey(Media),
  likes: Schema.optionalKey(MinLikes),
  did: Schema.optionalKey(Did),
  surface: Schema.optionalKey(Surface)
})

export type LibrarySearch = typeof LibrarySearch.Type

/** Each filter's choices, in the menu's order, with their labels. */
export const SINCE: ReadonlyArray<readonly [Since, string]> = [
  ["day", "Past day"],
  ["week", "Past week"],
  ["month", "Past month"],
  ["quarter", "Past 3 months"]
]
export const MEDIA: ReadonlyArray<readonly [Media, string]> = [
  ["any", "Any media"],
  ["photo", "Photos"],
  ["video", "Videos"],
  ["gif", "GIFs"]
]
export const DID: ReadonlyArray<readonly [Did, string]> = [
  ["read", "Read"],
  ["opened", "Opened"],
  ["liked", "Liked"],
  ["replied", "Replied to"],
  ["bookmarked", "Bookmarked"]
]
export const LIKES: ReadonlyArray<readonly [MinLikes, string]> = [
  [10, "10+ likes"],
  [100, "100+ likes"],
  [1000, "1K+ likes"],
  [10000, "10K+ likes"]
]
export const SURFACES: ReadonlyArray<readonly [Surface, string]> = [
  ["forYou", "For You"],
  ["following", "Following"],
  ["search", "Search"],
  ["profile", "Profiles"],
  ["post", "Post pages"],
  ["notifications", "Notifications"],
  ["bookmarks", "Bookmarks"],
  ["list", "Lists"]
]

const DAYS: Readonly<Record<Since, number>> = { day: 1, week: 7, month: 30, quarter: 91 }

/** An author as typed, as the API matches it: the handle without its `@`, or nothing for blank. */
export const authorOf = (typed: string): string | undefined => {
  const handle = typed.trim().replace(/^@+/, "")
  return handle === "" ? undefined : handle
}

/** The words as the API takes them: trimmed, nothing for blank, at most 200 characters. */
export const wordsOf = (typed: string): string | undefined => {
  const words = typed.trim().slice(0, 200)
  return words === "" ? undefined : words
}

/** The API's query for a search, `now` dating "past week" and the rest; the account the sidebar scopes to wins. */
export const searchQuery = (search: LibrarySearch, now: number, scoped: AccountId | undefined) => {
  const account = scoped ?? search.account
  const words = search.q === undefined ? undefined : wordsOf(search.q)
  const author = search.author === undefined ? undefined : authorOf(search.author)
  return {
    ...(words === undefined ? {} : { q: words }),
    ...(account === undefined ? {} : { account }),
    ...(author === undefined ? {} : { author }),
    ...(search.since === undefined ? {} : { from: DateTime.makeUnsafe(now - DAYS[search.since] * 86_400_000) }),
    ...(search.media === undefined ? {} : { media: search.media }),
    ...(search.likes === undefined ? {} : { minLikes: search.likes }),
    ...(search.did === undefined ? {} : { did: search.did }),
    ...(search.surface === undefined ? {} : { surface: search.surface })
  }
}

/** `search` with `change` applied, leaving out what is unset or blank. */
export const withSearch = (
  search: LibrarySearch,
  change: { readonly [K in keyof LibrarySearch]?: LibrarySearch[K] | undefined }
): LibrarySearch => {
  const next: Record<string, unknown> = { ...search, ...change }
  return Object.fromEntries(
    Object.entries(next).filter(([, value]) => value !== undefined && value !== "")
  ) as LibrarySearch
}

/** How many filters are on, words aside: the phone's Filters button shows it. */
export const filtersOn = (search: LibrarySearch): number =>
  [search.account, search.author, search.since, search.media, search.likes, search.did, search.surface]
    .filter((value) => value !== undefined).length
