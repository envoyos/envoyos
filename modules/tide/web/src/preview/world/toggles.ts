// What the panel does to the world: a suggestion arrives, captures go stale, the waiting suggestions are skipped, a scheduled post goes
// out, an account with nothing captured is added. Each takes the time it was made at, so a reload plays it the same.
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { CaptureId, XPostId } from "@envoyos/tide-domain/Ids"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"
import { defineAction } from "../store.ts"
import { freshAccount } from "./cast.ts"
import { exampleFor } from "./editorial.ts"
import { previewId, xId } from "./ids.ts"
import { createSuggestion, type Move, moveSuggestion, type NewSuggestion } from "./moves.ts"
import { accountProfile } from "./people.ts"
import { analyticsOf, countsOf, makePost, metricsOf } from "./posts.ts"
import { nextNumber } from "./sequence.ts"
import { createAccount } from "./setup.ts"
import { AGENT_DEVICE } from "./suggestions.ts"

const HOUR = 3_600_000

/** What tide suggests of each kind when the panel makes one arrive. */
export const ARRIVALS: Readonly<Record<SuggestionKind, string>> = {
  reply: "Reply",
  mentionReply: "Reply to a mention",
  quote: "Quote",
  post: "Post",
  thread: "Thread",
  visual: "Visual",
  videoIdea: "Video idea",
  article: "Article"
}

/** A suggestion of `kind` arrives for an account (the first when `account` is null), made at `at`. */
export const arriveSuggestion = defineAction("arriveSuggestion", (world, account, kind, at) => {
  const record = world.accounts.find((each) => account === null || each.account.id === account) ?? world.accounts[0]
  if (record === undefined) return []
  const made = Number(at)
  const chosen = String(kind) as SuggestionKind
  const answers = chosen === "reply" || chosen === "quote" || chosen === "mentionReply"
  const target = chosen === "mentionReply"
    ? world.mentions.get(record.account.id)?.[0]?.card.post.id
    : world.feeds.get(record.account.id)?.[0]
  if (answers && target === undefined) return []
  const input: NewSuggestion = {
    account: record.account.id,
    kind: chosen,
    ...exampleFor(
      record.account.handle,
      chosen,
      target === undefined ? "" : world.posts.get(target)?.card.post.text ?? "",
      world.suggestions.length
    ),
    by: { kind: "cycle", deviceId: AGENT_DEVICE },
    ...(answers ? { targetPostId: target!, expiresAt: made + 2 * HOUR } : { suggestedAt: made + 5 * HOUR })
  }
  return createSuggestion.def.apply(world, JSON.stringify(input))
})

/** Every account's last capture set: fresh (minutes ago), stale (three days ago) or never. */
export const setCapture = defineAction("setCapture", (world, state, at) => {
  const now = Number(at)
  for (const record of world.accounts) {
    record.lastCaptureAt = state === "fresh" ? now - 5 * 60_000 : state === "stale" ? now - 3 * 24 * HOUR : null
    record.analyticsAt = record.lastCaptureAt === null ? null : record.lastCaptureAt - 20 * HOUR
  }
  return [
    LiveEvent.cases.CaptureParsed.make({
      captureId: previewId("capture", nextNumber(world)) as CaptureId,
      accounts: world.accounts.map((record) => record.account.id)
    })
  ]
})

/** Every suggestion waiting for a decision is skipped, so Home shows its empty state. */
export const clearInbox = defineAction("clearInbox", (world) => {
  const waiting = world.suggestions.filter((record) => record.suggestion.status === "proposed")
  const skip: Move = { _tag: "skip", reasons: ["other"] }
  return waiting.flatMap((record) => moveSuggestion.def.apply(world, record.suggestion.id, JSON.stringify(skip)) ?? [])
})

/** The soonest scheduled post goes out at `at`: the capture shows it on X and tide matches it to its suggestion. */
export const publishNext = defineAction("publishNext", (world, at) => {
  const next = world.suggestions
    .map((record) => record.suggestion)
    .filter((suggestion) => suggestion.status === "scheduled")
    .sort((a, b) => a.scheduledAt!.epochMilliseconds - b.scheduledAt!.epochMilliseconds)[0]
  const record = world.accounts.find((each) => each.account.id === next?.accountId)
  if (next === undefined || record === undefined) return []

  const posted = Number(at)
  const card = makePost({
    id: xId(500_000 + nextNumber(world)) as XPostId,
    author: accountProfile(record.cast, world.now),
    text: textOf(effectiveDraft(next)),
    at: posted,
    counts: countsOf(0)
  })
  world.posts.set(card.post.id, {
    card,
    seenBy: [record.account.id],
    surface: "profile",
    seenAt: posted,
    own: record.account.id,
    metrics: metricsOf(card.post, posted),
    analytics: analyticsOf(card.post, posted),
    onTopic: true
  })
  // Posted when it was due, so the plan shows it posted rather than late.
  const index = world.suggestions.findIndex((each) => each.suggestion.id === next.id)
  world.suggestions[index] = {
    ...world.suggestions[index]!,
    suggestion: new Suggestion({ ...next, scheduledAt: DateTime.makeUnsafe(posted) })
  }
  const post: Move = {
    _tag: "post",
    postId: card.post.id,
    postedAt: posted,
    match: { by: next.kind === "thread" ? "thread" : "text", similarity: 1, confidence: "sure" }
  }
  return moveSuggestion.def.apply(world, next.id, JSON.stringify(post)) ?? []
})

/** An account added that the extension hasn't captured yet: its empty states. */
export const addEmptyAccount = defineAction("addEmptyAccount", (world) => {
  const n = Math.max(0, ...world.accounts.map((record) => record.cast.n)) + 1
  const { colour, handle } = freshAccount(n)
  return createAccount.def.apply(world, JSON.stringify({ handle, colour }))
})
