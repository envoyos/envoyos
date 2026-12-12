// Heavy shaped into a day's session: its made-up cycles and memory, and a session's worth of states on its recorded
// suggestions (priorities, kept, closed today, unsure matches). Built as data, like the rest of the world, so it never
// depends on the store's actions.
import type { AccountId, SuggestionEventId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { SuggestionEvent, type SuggestionEventData } from "@envoyos/tide-domain/suggestions/Events"
import { isOriginal } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft, type Priority } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"
import { heavyAsks } from "./asks.ts"
import { heavyCycles } from "./cycles.ts"
import { shapeGrowth } from "./growth.ts"
import { previewId, xId } from "./ids.ts"
import { heavyMemory } from "./memory.ts"
import { accountProfile } from "./people.ts"
import { analyticsOf, countsOf, makePost, metricsOf } from "./posts.ts"
import { nextNumber } from "./sequence.ts"
import type { World } from "./World.ts"

const HOUR = 3_600_000
const PRIORITIES: ReadonlyArray<Priority> = ["now", "today", "week"]
const OWNER: Origin = { kind: "owner" }

export const proposedOf = (world: World) =>
  world.suggestions
    .map((record) => record.suggestion)
    .filter((suggestion) => suggestion.status === "proposed")
    .toSorted((a, b) => b.createdAt.epochMilliseconds - a.createdAt.epochMilliseconds)

export const ownPostsOf = (world: World, account: AccountId): ReadonlyArray<XPostId> =>
  [...world.posts.values()]
    // A repost is never what a suggestion became.
    .filter((record) => record.own === account && record.card.post.repostOf === null)
    .toSorted((a, b) => b.seenAt - a.seenAt)
    .map((record) => record.card.post.id)

export const replace = (world: World, suggestion: Suggestion) => {
  const index = world.suggestions.findIndex((record) => record.suggestion.id === suggestion.id)
  if (index !== -1) world.suggestions[index] = { ...world.suggestions[index]!, suggestion }
}

/** A post of the account's own, captured now: what an unsure match points at when the world has none. */
export const capturedPost = (world: World, account: AccountId, text: string, at: number): XPostId => {
  const record = world.accounts.find((each) => each.account.id === account)!
  const card = makePost({
    id: xId(600_000 + nextNumber(world)) as XPostId,
    author: accountProfile(record.cast, world.now),
    text,
    at,
    counts: countsOf(0)
  })
  world.posts.set(card.post.id, {
    card,
    seenBy: [account],
    surface: "profile",
    seenAt: at,
    own: account,
    metrics: metricsOf(card.post, at),
    analytics: analyticsOf(card.post, at),
    onTopic: true
  })
  return card.post.id
}

/** `suggestion` as an unsure match against `candidates`, most similar first. */
export const unsure = (suggestion: Suggestion, candidates: ReadonlyArray<XPostId>) =>
  new Suggestion({
    ...suggestion,
    match: {
      by: "text",
      similarity: 0.74,
      confidence: "unsure",
      candidates: candidates.map((postId, index) => ({ postId, similarity: 0.74 - index * 0.12 }))
    }
  })

/**
 * Heavy shaped into a day's session: cycles and memory made up, the recorded suggestions spread over the three
 * priorities, two originals and a reply kept, one posted, one skipped and one expired today, and two unsure matches
 * (one with two candidates).
 */
export const shapeHeavy = (world: World): World => {
  const accounts = world.accounts.map((record) => record.account.id)
  world.cycles = heavyCycles(world.now, accounts)
  world.asks = heavyAsks(world)
  const first = accounts[0]
  const person = first === undefined ? undefined : world.mentions.get(first)?.[0]?.card.author?.id
  const post = first === undefined ? undefined : ownPostsOf(world, first)[0]
  world.memory.push(...heavyMemory({
    now: world.now,
    account: first,
    person: person as XUserId | undefined,
    post,
    lastCycle: world.cycles.find((cycle) => cycle.status === "finished")
  }))

  const proposed = proposedOf(world)
  proposed.forEach((suggestion, index) => {
    replace(world, new Suggestion({ ...suggestion, priority: PRIORITIES[index % 3]! }))
  })
  const originals = proposed.filter((suggestion) => isOriginal(suggestion.kind))
  const reply = proposed.find((suggestion) => !isOriginal(suggestion.kind))
  // Each closed or kept here as the owner did it, an hour ago, with the move in its history.
  const at = DateTime.makeUnsafe(world.now - HOUR)
  const settle = (suggestion: Suggestion | undefined, fields: Partial<Suggestion>, data: SuggestionEventData) => {
    if (suggestion === undefined) return
    const index = world.suggestions.findIndex((record) => record.suggestion.id === suggestion.id)
    const record = world.suggestions[index]!
    const event = new SuggestionEvent({
      id: previewId("sevent", nextNumber(world)) as SuggestionEventId,
      suggestionId: suggestion.id,
      at,
      by: OWNER,
      data
    })
    world.suggestions[index] = {
      suggestion: new Suggestion({ ...record.suggestion, ...fields, updatedAt: at }),
      events: [...record.events, event]
    }
  }
  settle(originals[0], { status: "kept" }, { kind: "kept" })
  settle(originals[1], { status: "kept" }, { kind: "kept" })
  settle(reply, { status: "kept" }, { kind: "kept" })
  settle(originals[2], { status: "skipped" }, { kind: "skipped", reasons: ["tooSalesy"], note: null })
  const posted = originals[3]
  if (posted !== undefined) {
    const postId = ownPostsOf(world, posted.accountId)[0] ?? null
    const match = { by: "owner", similarity: null, confidence: "sure" } as const
    settle(posted, { status: "posted", postedPostId: postId, postedAt: at, match }, { kind: "posted", postId, match })
  }
  const expired = originals[4]
  if (expired !== undefined) {
    const at = DateTime.makeUnsafe(world.now - HOUR)
    replace(world, new Suggestion({ ...expired, status: "expired", expiresAt: at, updatedAt: at }))
  }
  // The first unsure match has one candidate, the second two.
  for (const [index, suggestion] of [originals[5], originals[6]].entries()) {
    if (suggestion === undefined) continue
    const own = ownPostsOf(world, suggestion.accountId)
    const wanted = index + 1
    const candidates = own.length > wanted ? own.slice(1, 1 + wanted) : [
      capturedPost(world, suggestion.accountId, textOf(effectiveDraft(suggestion)), world.now - 2 * HOUR)
    ]
    replace(
      world,
      unsure(world.suggestions.find((record) => record.suggestion.id === suggestion.id)!.suggestion, candidates)
    )
  }
  shapeGrowth(world)
  return world
}
