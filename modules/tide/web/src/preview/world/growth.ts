// Growth as the preview makes it up: who waits for an answer, the reply windows open, each own post's tags and each
// account's cadence. New person has none of it. Heavy's is shaped from its recording (`shapeGrowth`): people who
// replied to or mentioned an account and were never answered wait, two fresh posts in the feed open windows. The
// panel opens more (`growthActions.ts`).
import type { Cadence } from "@envoyos/tide-domain/cadence/Cadence"
import type { HealthDay } from "@envoyos/tide-domain/health/Health"
import type { AccountId, SuggestionEventId, SuggestionId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { briefOf } from "@envoyos/tide-domain/memory/Memory"
import { PersonStats } from "@envoyos/tide-domain/people/PeopleStats"
import type { PersonStanding } from "@envoyos/tide-domain/people/Person"
import { SuggestionEvent } from "@envoyos/tide-domain/suggestions/Events"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { PostFormat, PostTags } from "@envoyos/tide-domain/tags/Tags"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"
import { replyFor } from "./editorial.ts"
import { type ExperimentRecord, heavyExperiments } from "./experiments.ts"
import { heavyHealth } from "./health.ts"
import { previewId } from "./ids.ts"
import { nextNumber } from "./sequence.ts"
import type { World } from "./World.ts"

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Someone waiting for an account's answer, to the post of theirs it would answer. */
export interface WaitingRecord {
  readonly accountId: AccountId
  readonly person: XUser
  readonly post: PostCard
  readonly standing: PersonStanding
  readonly since: number
  readonly stats: PersonStats
}

/** A reply window open for an account: a fresh post by someone in a circle, and the reply drafted for it. */
export interface WindowRecord {
  readonly accountId: AccountId
  readonly post: PostCard
  readonly suggestionId: SuggestionId
  readonly seenAt: number
  readonly closesAt: number
  readonly expiresAt: number
}

export interface Growth {
  waiting: Array<WaitingRecord>
  /** Experiments, newest first (`experiments.ts`). */
  experiments: Array<ExperimentRecord>
  /** Each account's health, newest day first (`health.ts`). */
  readonly health: Map<AccountId, Array<HealthDay>>
  windows: Array<WindowRecord>
  /** Own posts' tags, by post id. */
  readonly tags: Map<string, PostTags>
  /** Each account's cadence where its brief has none. */
  readonly cadence: Map<AccountId, Cadence>
}

/** No growth yet: New person, and Heavy before it is shaped. */
export const noGrowth = (): Growth => ({
  waiting: [],
  experiments: [],
  health: new Map(),
  windows: [],
  tags: new Map(),
  cadence: new Map()
})

const CIRCLES: ReadonlyArray<string | null> = ["inner", "peers", null, "targets", "team"]
const HOOKS = ["a number up front", "a question", "a bold claim", "a short story", "a before and after"] as const
const TOPICS = ["shipping", "pricing", "design", "hiring", "growth", "tooling"] as const

/** How a person and an account answered each other, made up from where they are in the list. */
const statsOf = (accountId: AccountId, person: XUser, post: PostCard, since: number, n: number, now: number) =>
  new PersonStats({
    accountId,
    xUserId: person.id as XUserId,
    theirReplies30d: 2 + (n * 3) % 9,
    yourReplies30d: (n * 5) % 7,
    theirMentions30d: n % 4,
    theirLikes30d: 4 + (n * 7) % 20,
    yourQuotes30d: n % 2,
    lastFromThemAt: DateTime.makeUnsafe(since),
    lastFromYouAt: n % 3 === 0 ? null : DateTime.makeUnsafe(since - (n + 2) * DAY),
    waitingSince: DateTime.makeUnsafe(since),
    waitingPostId: post.post.id,
    computedAt: DateTime.makeUnsafe(now)
  })

/** `person` waiting for `accountId`'s answer to `post` since `since`, the `n`th made up. */
export const waitingOf = (
  accountId: AccountId,
  person: XUser,
  post: PostCard,
  since: number,
  n: number,
  now: number
): WaitingRecord => ({
  accountId,
  person,
  post,
  standing: { circle: CIRCLES[n % CIRCLES.length] ?? null, reply: n % 5 === 4 ? "careful" : null },
  since,
  stats: statsOf(accountId, person, post, since, n, now)
})

/**
 * A reply drafted for a window on `post`, kept in the world as a proposed reply with priority Now, made by the
 * window's model job; and the window, seen at `seenAt`.
 */
export const openWindowOn = (world: World, accountId: AccountId, post: PostCard, seenAt: number): WindowRecord => {
  const id = previewId("suggestion", nextNumber(world)) as SuggestionId
  const at = DateTime.makeUnsafe(seenAt)
  // The window counts from when the post went up; a post seen a little after it was written.
  const posted = seenAt - 4 * MINUTE
  const closesAt = posted + 2 * HOUR
  const expiresAt = posted + DAY
  const { angle, why } = replyFor(post.post.text)
  const draft = { kind: "reply" as const, angle }
  const origin = { kind: "model" as const, job: "windowDraft", model: "claude-sonnet-preview" }
  world.suggestions.unshift({
    suggestion: new Suggestion({
      id,
      accountId,
      kind: "reply",
      status: "proposed",
      draft,
      yourDraft: null,
      why,
      priority: "now",
      targetPostId: post.post.id,
      targetAuthorId: post.post.authorId,
      suggestedAt: at,
      scheduledAt: null,
      expiresAt: DateTime.makeUnsafe(expiresAt),
      postedPostId: null,
      postedAt: null,
      match: null,
      outcome: null,
      origin,
      lastNote: null,
      createdAt: at,
      updatedAt: at
    }),
    events: [
      new SuggestionEvent({
        id: previewId("sevent", nextNumber(world)) as SuggestionEventId,
        suggestionId: id,
        at,
        by: origin,
        data: { kind: "created", draft }
      })
    ]
  })
  const window = { accountId, post, suggestionId: id, seenAt, closesAt, expiresAt }
  world.growth.windows.push(window)
  return window
}

/** Made-up tags for an own post, the same every load: a format, an opening, a topic or two, and its length. */
const tagsOf = (post: PostCard, pillars: ReadonlyArray<string>, now: number): PostTags => {
  const seed = Number(post.post.id.slice(-3))
  const length = Array.from(post.post.text).length
  const topics = pillars.length > 0 ? pillars : TOPICS
  return new PostTags({
    hook: HOOKS[seed % HOOKS.length]!,
    format: PostFormat.literals[seed % 6]!,
    topics: seed % 3 === 0 ?
      [topics[seed % topics.length]!, topics[(seed + 1) % topics.length]!] :
      [topics[seed % topics.length]!],
    length: length < 100 ? "short" : length < 280 ? "medium" : "long",
    byOwner: false,
    taggedAt: DateTime.makeUnsafe(now - DAY)
  })
}

/** Who wrote a post, when it isn't one of the person's own accounts. */
const authorOf = (world: World, card: PostCard): XUser | null =>
  card.author === null || world.accounts.some((record) => record.account.xUserId === card.author?.id) ?
    null :
    card.author

/**
 * Heavy's growth from its recording: a cadence for each account, tags for its own posts, up to three people waiting
 * per account (those who replied to, quoted or mentioned it and were never answered), 28 days of health, two
 * experiments and a linked pair on the first account, and two windows open on its feed, one fresh and one about to
 * close.
 */
export const shapeGrowth = (world: World) => {
  const { now } = world
  const pillarsOf = (account: AccountId) =>
    briefOf(
      world.memory.map(({ entry }) => entry).filter((entry) => entry.status === "active" && entry.accountId === account)
    )
      .pillars
  world.accounts.forEach((record, index) => {
    const account = record.account.id
    world.growth.cadence.set(account, { posts: 3 - (index % 2), replies: 12 - index * 4, threads: 1, long: 0 })
    for (const post of world.posts.values()) {
      if (post.own === account) world.growth.tags.set(post.card.post.id, tagsOf(post.card, pillarsOf(account), now))
    }
    const seen = new Set<string>()
    for (const mention of world.mentions.get(account) ?? []) {
      const person = authorOf(world, mention.card)
      if (mention.answered || person === null || seen.has(person.id) || seen.size === 3) continue
      seen.add(person.id)
      // Within the week people wait, however old the recording is.
      const since = Math.max(mention.card.post.createdAt.epochMilliseconds, now - (seen.size * 9 + 2) * HOUR)
      world.growth.waiting.push(waitingOf(account, person, mention.card, since, world.growth.waiting.length, now))
    }
  })

  for (const [account, days] of heavyHealth(world)) world.growth.health.set(account, days)
  const first = world.accounts[0]?.account.id
  if (first === undefined) return
  world.growth.experiments = heavyExperiments(world, first)
  linkPair(world)
  const fresh = (world.feeds.get(first) ?? [])
    .flatMap((id) => {
      const card = world.posts.get(id)?.card
      return card === undefined || card.post.replyTo !== null || card.post.repostOf !== null ||
          authorOf(world, card) === null ?
        [] :
        [card]
    })
    .slice(0, 2)
  fresh.forEach((card, index) => openWindowOn(world, first, card, now - (index === 0 ? 20 : 104) * MINUTE))
}

/**
 * Two proposed originals scheduled for tomorrow three hours apart, each `partOf` the other: an announcement and its
 * follow-up, as the Calendar draws a linked pair. On two accounts when there are two.
 */
const linkPair = (world: World) => {
  const proposed = world.suggestions.filter(({ suggestion }) =>
    suggestion.status === "proposed" && (suggestion.kind === "post" || suggestion.kind === "quote") &&
    suggestion.match === null
  )
  const first = proposed[0]?.suggestion
  const second = proposed.find(({ suggestion }) => suggestion.accountId !== first?.accountId)?.suggestion ??
    proposed[1]?.suggestion
  if (first === undefined || second === undefined) return
  const tomorrow = Math.ceil(world.now / DAY) * DAY + 9 * HOUR
  for (const [suggestion, other, at] of [[first, second, tomorrow], [second, first, tomorrow + 3 * HOUR]] as const) {
    const index = world.suggestions.findIndex((record) => record.suggestion.id === suggestion.id)
    world.suggestions[index] = {
      ...world.suggestions[index]!,
      suggestion: new Suggestion({
        ...suggestion,
        status: "scheduled",
        scheduledAt: DateTime.makeUnsafe(at),
        links: [{ type: "partOf", id: other.id }]
      })
    }
  }
}

/** Whether a suggestion is one a window can still show: open, not posted or closed. */
export const isOpen = (suggestion: Suggestion) =>
  suggestion.status === "proposed" || suggestion.status === "kept" || suggestion.status === "scheduled"

/** The open mention reply drafted for `post`, if any. */
export const draftedReplyTo = (world: World, accountId: AccountId, post: XPostId): SuggestionId | null =>
  world.suggestions.find(({ suggestion }) =>
    suggestion.accountId === accountId && suggestion.kind === "mentionReply" && suggestion.targetPostId === post &&
    isOpen(suggestion)
  )?.suggestion.id ?? null
