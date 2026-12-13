/**
 * What the agent's tools take and give besides the domain's own models: references by id or handle, the parameters
 * lists share, and short forms of posts, people, suggestions and memory (the default for lists, to keep an agent's
 * context small).
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import type { PostCard } from "../library/PostCard.ts"
import type { MemoryEntry } from "../memory/Memory.ts"
import { textOf } from "../suggestions/Draft.ts"
import { effectiveDraft } from "../suggestions/Lifecycle.ts"
import type { Suggestion } from "../suggestions/Suggestion.ts"
import type { XUser } from "../x/XUser.ts"

const describe = <S extends Schema.Top>(schema: S, description: string) => schema.annotate({ description })

/**
 * One of the owner's accounts: its id (`account_…`) or its handle.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountRef = describe(Schema.String, "Account id or handle")

/**
 * A person on X: their handle or their X user id (digits).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PersonRef = describe(Schema.String, "Handle or X user id")

/**
 * The parameters every list takes: paging, and short (`brief`, the default) or full items.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Paging = {
  pageSize: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
  pageToken: Schema.optionalKey(Schema.String),
  detail: Schema.optionalKey(Schema.Literals(["brief", "full"]))
}

/**
 * Only from this time on (ISO 8601).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Since = Schema.optionalKey(Schema.DateTimeUtcFromString)

/**
 * A window of days back from now.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Days = Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 365 })))

const cut = (text: string, length: number) => {
  const flat = text.replace(/\s+/g, " ").trim()
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat
}

/**
 * A post in short: its id and link, author, when, its text (cut at 280 characters), and its counts.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShortPost = Schema.Struct({
  id: Schema.String,
  url: Schema.NullOr(Schema.String),
  author: Schema.NullOr(Schema.String),
  at: Schema.String,
  text: Schema.String,
  likes: Schema.Int,
  replies: Schema.Int,
  reposts: Schema.Int,
  views: Schema.NullOr(Schema.Int),
  quoting: Schema.NullOr(Schema.String)
})

/**
 * A card as a short post.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const shortPost = (card: PostCard): typeof ShortPost.Type => ({
  id: card.post.id,
  url: card.author === null ? null : `https://x.com/${card.author.handle}/status/${card.post.id}`,
  author: card.author === null ? null : `@${card.author.handle}`,
  at: DateTime.formatIso(card.post.createdAt),
  text: cut(card.post.text, 280),
  likes: card.post.counts.likes,
  replies: card.post.counts.replies,
  reposts: card.post.counts.reposts,
  views: card.post.counts.views,
  quoting: card.quoted === null ? null : cut(card.quoted.post.text, 140)
})

/**
 * A person in short: who, how many follow them, their bio (cut at 160 characters).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShortPerson = Schema.Struct({
  id: Schema.String,
  handle: Schema.String,
  name: Schema.String,
  followers: Schema.Int,
  bio: Schema.NullOr(Schema.String)
})

/**
 * A profile as a short person.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const shortPerson = (person: XUser): typeof ShortPerson.Type => ({
  id: person.id,
  handle: person.handle,
  name: person.name,
  followers: person.followers,
  bio: person.bio === null ? null : cut(person.bio, 160)
})

/**
 * A suggestion in short: its account's handle, kind, where it is, its text as it stands (cut at 200 characters), why,
 * what it answers, when it expires, and how it did against the account's median impressions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShortSuggestion = Schema.Struct({
  id: Schema.String,
  account: Schema.String,
  kind: Schema.String,
  status: Schema.String,
  priority: Schema.String,
  text: Schema.String,
  why: Schema.NullOr(Schema.String),
  target: Schema.NullOr(Schema.String),
  expiresAt: Schema.String,
  outcome: Schema.NullOr(Schema.Number)
})

/**
 * A suggestion of the account `handle` as a short suggestion.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const shortSuggestion = (suggestion: Suggestion, handle: string): typeof ShortSuggestion.Type => ({
  id: suggestion.id,
  account: `@${handle}`,
  kind: suggestion.kind,
  status: suggestion.status,
  priority: suggestion.priority,
  text: cut(textOf(effectiveDraft(suggestion)), 200),
  why: suggestion.why,
  target: suggestion.targetPostId,
  expiresAt: DateTime.formatIso(suggestion.expiresAt),
  outcome: suggestion.outcome?.relative?.impressions ?? null
})

/**
 * A memory entry in short: what it says, where it is in its life, and whom it is about (the account's handle; the
 * person's X user id, which `tide_people_get` takes).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShortMemory = Schema.Struct({
  id: Schema.String,
  scope: Schema.String,
  kind: Schema.String,
  field: Schema.NullOr(Schema.String),
  text: Schema.String,
  status: Schema.String,
  seenCount: Schema.Int,
  account: Schema.NullOr(Schema.String),
  person: Schema.NullOr(Schema.String)
})

/**
 * An entry as a short memory, its account named by `handle`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const shortMemory = (entry: MemoryEntry, handle: string | null): typeof ShortMemory.Type => ({
  id: entry.id,
  scope: entry.scope,
  kind: entry.kind,
  field: entry.field,
  text: entry.text,
  status: entry.status,
  seenCount: entry.seenCount,
  account: handle === null ? null : `@${handle}`,
  person: entry.xUserId
})

/**
 * A page of `item`s.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const PageOf = <S extends Schema.Top>(item: S) =>
  Schema.Struct({ items: Schema.Array(item), nextPageToken: Schema.NullOr(Schema.String) })

/**
 * A list's result: short items by default, the full models with `detail: "full"`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const ListOf = <Short extends Schema.Top, Full extends Schema.Top>(short: Short, full: Full) =>
  Schema.Union([PageOf(short), PageOf(full)])
