// What the app does to suggestions, as the server does it: a move is checked against the lifecycle (`planMove`, which
// the mock API reads to refuse one), then applied as a saved action that keeps the history and tells the app.
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { AccountId, MediaId, SuggestionEventId, SuggestionId, XPostId } from "@envoyos/tide-domain/Ids"
import type { Match } from "@envoyos/tide-domain/matching/Match"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { type Draft, sameDraft, withMedia, withoutMedia } from "@envoyos/tide-domain/suggestions/Draft"
import { SuggestionEvent, type SuggestionEventData } from "@envoyos/tide-domain/suggestions/Events"
import { expiryOf, type SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import {
  canMove,
  effectiveDraft,
  expiryWhenScheduled,
  isOpen,
  lastOpenStatus,
  type Priority,
  restorable,
  type SkipReason,
  type SuggestionStatus
} from "@envoyos/tide-domain/suggestions/Lifecycle"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"
import { defineAction } from "../store.ts"
import { previewId } from "./ids.ts"
import { nextNumber } from "./sequence.ts"
import type { SuggestionRecord } from "./suggestions.ts"
import type { World } from "./World.ts"

/** A move the person makes (or the capture, for `post`), in a form a saved action carries (times as epoch ms). */
export type Move =
  | { readonly _tag: "keep" }
  | { readonly _tag: "edit"; readonly draft: Draft }
  | { readonly _tag: "schedule"; readonly at: number }
  | { readonly _tag: "unschedule" }
  | { readonly _tag: "note"; readonly text: string | null }
  | { readonly _tag: "skip"; readonly reasons: ReadonlyArray<SkipReason>; readonly note?: string }
  | { readonly _tag: "restore" }
  | { readonly _tag: "post"; readonly postId: XPostId | null; readonly postedAt?: number; readonly match: Match }
  | { readonly _tag: "rejectPost"; readonly postId: XPostId | null }

/** Why the server refuses a move: its status doesn't allow it, or a skip is past its restore window. */
export type Refusal = "statusNotAllowed" | "restoreWindowPassed"

const lastSkippedAt = (events: ReadonlyArray<SuggestionEvent>) =>
  events.findLast((event) => event.data.kind === "skipped")?.at

/** Where `move` takes the suggestion of `record` at `now`, or why the server refuses it. */
export const planMove = (record: SuggestionRecord, move: Move, now: number): SuggestionStatus | Refusal => {
  const { status, postedPostId, match } = record.suggestion
  const allowedTo = (allowed: boolean, to: SuggestionStatus) => allowed ? to : "statusNotAllowed"
  switch (move._tag) {
    case "keep":
      return allowedTo(canMove(status, "kept"), "kept")
    case "edit":
      return allowedTo(isOpen(status), status)
    case "note":
      return status
    case "schedule":
      return allowedTo(canMove(status, "scheduled"), "scheduled")
    case "unschedule":
      return allowedTo(status === "scheduled", "kept")
    case "skip":
      return allowedTo(canMove(status, "skipped"), "skipped")
    case "restore": {
      if (status !== "skipped") return "statusNotAllowed"
      const skippedAt = lastSkippedAt(record.events)
      return skippedAt === undefined || restorable(skippedAt, DateTime.makeUnsafe(now))
        ? "proposed"
        : "restoreWindowPassed"
    }
    case "post":
      // Posted first by the owner, then the post found: filled in.
      return allowedTo(
        isOpen(status) || (status === "posted" && postedPostId === null && move.postId !== null),
        "posted"
      )
    case "rejectPost":
      if (status === "posted") return allowedTo(postedPostId === move.postId, lastOpenStatus(record.events))
      return allowedTo(
        isOpen(status) && move.postId !== null &&
          match?.candidates?.some((each) => each.postId === move.postId) === true,
        status
      )
  }
}

const changesOf = (suggestion: Suggestion, move: Move, now: number, timeZone: string): Partial<Suggestion> => {
  switch (move._tag) {
    case "edit":
      return { yourDraft: sameDraft(move.draft, suggestion.draft) ? null : move.draft }
    case "schedule": {
      const at = DateTime.makeUnsafe(move.at)
      return { scheduledAt: at, expiresAt: expiryWhenScheduled(suggestion.expiresAt, at, timeZone) }
    }
    case "unschedule":
    case "skip":
      return { scheduledAt: null }
    case "note":
      return { lastNote: move.text }
    case "post":
      return {
        postedPostId: move.postId,
        postedAt: DateTime.makeUnsafe(move.postedAt ?? now),
        match: move.match
      }
    case "rejectPost": {
      if (suggestion.status === "posted") return { postedPostId: null, postedAt: null, match: null, outcome: null }
      const left = suggestion.match?.candidates?.filter((each) => each.postId !== move.postId) ?? []
      return { match: left.length === 0 ? null : { ...suggestion.match!, candidates: left } }
    }
    case "keep":
    case "restore":
      return {}
  }
}

// What the history keeps of a move, as the server records it; an edit that changes nothing keeps nothing.
const eventOf = (record: SuggestionRecord, after: Suggestion, move: Move): SuggestionEventData | undefined => {
  const before = record.suggestion
  switch (move._tag) {
    case "keep":
      return { kind: "kept" }
    case "edit": {
      const [was, is] = [effectiveDraft(before), effectiveDraft(after)]
      return sameDraft(was, is) ? undefined : { kind: "edited", before: was, after: is }
    }
    case "schedule":
      return { kind: "scheduled", at: DateTime.makeUnsafe(move.at) }
    case "unschedule":
      return { kind: "unscheduled" }
    case "note":
      return { kind: "noted", text: move.text }
    case "skip":
      return { kind: "skipped", reasons: move.reasons, note: move.note ?? null }
    case "restore":
      return { kind: "restored" }
    case "post":
      return { kind: "posted", postId: move.postId, match: move.match }
    case "rejectPost":
      return {
        kind: "unposted",
        postId: move.postId,
        to: before.status === "posted" ? lastOpenStatus(record.events) : null
      }
  }
}

/** The suggestion with `id`, and where it sits in the world's list. */
export const findSuggestion = (world: World, id: string) => {
  const index = world.suggestions.findIndex((record) => record.suggestion.id === id)
  return index === -1 ? undefined : { index, record: world.suggestions[index]! }
}

const eventFor = (world: World, suggestionId: SuggestionId, at: number, by: Origin, data: SuggestionEventData) =>
  new SuggestionEvent({
    id: previewId("sevent", nextNumber(world)) as SuggestionEventId,
    suggestionId,
    at: DateTime.makeUnsafe(at),
    by,
    data
  })

/** Moves a suggestion (`move` as JSON), keeping the move in its history and telling the app. */
export const moveSuggestion = defineAction("moveSuggestion", (world, id, json) => {
  const found = findSuggestion(world, String(id))
  if (found === undefined) return []
  const move = JSON.parse(String(json)) as Move
  const { suggestion, events } = found.record
  const now = Date.now()
  const to = planMove(found.record, move, now)
  if (to === "statusNotAllowed" || to === "restoreWindowPassed") return []

  const next = new Suggestion({
    ...suggestion,
    ...changesOf(suggestion, move, now, world.settings.timeZone),
    status: to,
    updatedAt: DateTime.makeUnsafe(now)
  })
  // The capture matching a post is the server's doing; everything else is the owner's.
  const by: Origin = move._tag === "post" && move.match.by !== "owner"
    ? { kind: "server", reason: "match" }
    : { kind: "owner" }
  const data = eventOf(found.record, next, move)
  world.suggestions[found.index] = {
    suggestion: next,
    events: data === undefined ? events : [...events, eventFor(world, next.id, now, by, data)]
  }
  return [
    move._tag === "post" && move.postId !== null
      ? LiveEvent.cases.SuggestionPosted.make({ accountId: next.accountId, suggestionId: next.id, postId: move.postId })
      : LiveEvent.cases.SuggestionChanged.make({ accountId: next.accountId, suggestionId: next.id, status: to })
  ]
})

/** What a new suggestion holds, as the API's input or the panel's arrival gives it. */
export interface NewSuggestion {
  readonly account: AccountId
  readonly kind: SuggestionKind
  readonly draft: Draft
  readonly why?: string
  readonly priority?: Priority
  readonly targetPostId?: XPostId
  readonly suggestedAt?: number
  /** When it stops being worth posting; the kind's default (`expiryOf`) when left out. */
  readonly expiresAt?: number
  /** Made by the person (`POST /suggestions` from the app), or by the agent (the panel). */
  readonly by: Origin
}

/** The suggestion `input` makes at `now`, proposed, not yet in the world (`dryRun` answers it as it is). */
export const suggestionOf = (world: World, input: NewSuggestion, id: SuggestionId, now: number): Suggestion => {
  const target = input.targetPostId === undefined ? undefined : world.posts.get(input.targetPostId)?.card.post
  const at = DateTime.makeUnsafe(now)
  return new Suggestion({
    id,
    accountId: input.account,
    kind: input.kind,
    status: "proposed",
    draft: input.draft,
    yourDraft: null,
    why: input.why ?? null,
    priority: input.priority ?? "today",
    targetPostId: input.targetPostId ?? null,
    targetAuthorId: target?.authorId ?? null,
    suggestedAt: input.suggestedAt === undefined ? null : DateTime.makeUnsafe(input.suggestedAt),
    scheduledAt: null,
    expiresAt: input.expiresAt === undefined
      ? expiryOf(input.kind, at, target?.createdAt ?? null)
      : DateTime.makeUnsafe(input.expiresAt),
    postedPostId: null,
    postedAt: null,
    match: null,
    outcome: null,
    origin: input.by,
    lastNote: null,
    createdAt: at,
    updatedAt: at
  })
}

/** Adds a suggestion (`input` as JSON) as proposed, and tells the app it arrived. */
export const createSuggestion = defineAction("createSuggestion", (world, json) => {
  const input = JSON.parse(String(json)) as NewSuggestion
  const now = Date.now()
  const suggestion = suggestionOf(world, input, previewId("suggestion", nextNumber(world)) as SuggestionId, now)
  const event = eventFor(world, suggestion.id, now, input.by, { kind: "created", draft: input.draft })
  world.suggestions.unshift({ suggestion, events: [event] })
  return [
    LiveEvent.cases.SuggestionCreated.make({
      accountId: suggestion.accountId,
      suggestionId: suggestion.id,
      status: "proposed"
    })
  ]
})

/** Adds (`url` given, to thread part `part`) or removes (`url` null) a draft image of a suggestion. */
export const setSuggestionImage = defineAction("setSuggestionImage", (world, id, mediaId, url, part) => {
  const found = findSuggestion(world, String(id))
  if (found === undefined) return []
  const media = String(mediaId) as MediaId
  if (url === null) world.media.delete(media)
  else world.media.set(media, String(url))
  const { suggestion } = found.record
  // As the server: the owner's image goes on their version of the draft; a removed one leaves both.
  const drafts = url === null
    ? {
      draft: withoutMedia(suggestion.draft, media),
      yourDraft: suggestion.yourDraft === null ? null : withoutMedia(suggestion.yourDraft, media)
    }
    : { yourDraft: withMedia(effectiveDraft(suggestion), media, Number(part ?? 0)) ?? suggestion.yourDraft }
  world.suggestions[found.index] = {
    ...found.record,
    suggestion: new Suggestion({ ...suggestion, ...drafts, updatedAt: DateTime.makeUnsafe(Date.now()) })
  }
  return [
    LiveEvent.cases.SuggestionChanged.make({
      accountId: suggestion.accountId,
      suggestionId: suggestion.id,
      status: suggestion.status
    })
  ]
})
