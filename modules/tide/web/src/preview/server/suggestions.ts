// The mock API's suggestions and checks: lists and details from the world, every move checked against the lifecycle
// as the server checks it (refused on purpose when the panel says so, after a moment, so the screens' rollback shows),
// draft images uploaded to a made-up storage, and the draft, timing, conflict and duplicate checks the server runs.
import { TideApi } from "@envoyos/tide-domain/Api"
import { Created, MediaUpload, Scheduled, SuggestionDetail } from "@envoyos/tide-domain/api/SuggestionsApi"
import { Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { MediaId, SuggestionId, XPostId } from "@envoyos/tide-domain/Ids"
import { scheduleWarnings } from "@envoyos/tide-domain/plan/Timing"
import { DRAFT_MEDIA, DRAFT_MEDIA_COUNT, mediaOf, withMedia } from "@envoyos/tide-domain/suggestions/Draft"
import { feedbackOf } from "@envoyos/tide-domain/suggestions/Feedback"
import { answersPost, isOriginal } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft, isOpen } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { photoOf } from "../world/art.ts"
import { previewId } from "../world/ids.ts"
import {
  createSuggestion,
  findSuggestion,
  type Move,
  moveSuggestion,
  type NewSuggestion,
  planMove,
  setSuggestionImage,
  suggestionOf
} from "../world/moves.ts"
import { nextNumber } from "../world/sequence.ts"
import { originalsAround, pageOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"
import { relatedOf } from "./related.ts"

const DAY = 86_400_000

/** How far back feedback reads when no `since` is given, as the server reads it. */
const FEEDBACK_WINDOW_MS = 7 * DAY

/** How long a refused move waits before it's refused: long enough to see the move, then its rollback. */
const REFUSAL_MS = 700

/** Upload URLs the preview's storage answers (`uploads.ts`). */
export const UPLOAD_PREFIX = "/__preview/upload/"

export const SuggestionsGroupLive = HttpApiBuilder.group(
  TideApi,
  "suggestions",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    const findRecord = (id: SuggestionId) => {
      const found = findSuggestion(preview.world, id)
      return found === undefined
        ? Effect.fail(new NotFound({ resource: "suggestion", id }))
        : Effect.succeed(found.record)
    }
    const find = (id: SuggestionId) => Effect.map(findRecord(id), (record) => record.suggestion)

    const move = Effect.fnUntraced(function*(id: SuggestionId, change: Move) {
      const record = yield* findRecord(id)
      if (preview.settings.refuseMoves) {
        yield* Effect.sleep(REFUSAL_MS)
        return yield* new Conflict({ reason: "staleUpdate" })
      }
      const to = planMove(record, change, Date.now())
      if (to === "statusNotAllowed" || to === "restoreWindowPassed") return yield* new Conflict({ reason: to })
      preview.act(moveSuggestion(id, JSON.stringify(change)))
      return yield* find(id)
    })

    // The owner's own post: only a post the suggestion's account made can be what it became.
    const ownPost = (suggestion: Suggestion, postId: XPostId) => {
      const post = preview.world.posts.get(postId)
      return post?.own === suggestion.accountId
        ? Effect.succeed(post.card.post)
        : Effect.fail(new NotFound({ resource: "post", id: postId }))
    }

    return handlers.handleAll({
      create: ({ payload: { dryRun, ...input } }) =>
        Effect.gen(function*() {
          const world = preview.world
          yield* requireAccount(world, input.account)
          const now = Date.now()
          const targetPostId = input.targetPostId ?? null
          if (answersPost(input.kind) && targetPostId !== null && !world.posts.has(targetPostId)) {
            return yield* new NotFound({ resource: "post", id: targetPostId })
          }
          const fresh: NewSuggestion = {
            account: input.account,
            kind: input.kind,
            draft: input.draft,
            by: { kind: "owner" },
            ...(input.why === undefined ? {} : { why: input.why }),
            ...(input.priority === undefined ? {} : { priority: input.priority }),
            ...(input.targetPostId === undefined ? {} : { targetPostId: input.targetPostId }),
            ...(input.suggestedAt === undefined ? {} : { suggestedAt: input.suggestedAt.epochMilliseconds }),
            ...(input.expiresAt === undefined ? {} : { expiresAt: input.expiresAt.epochMilliseconds })
          }
          // Not written yet: a dry run answers it as it would be.
          const suggestion = suggestionOf(world, fresh, previewId("suggestion", 0) as SuggestionId, now)
          if (suggestion.expiresAt.epochMilliseconds <= now) {
            return yield* new InvalidRequest({ field: "expiresAt", problem: "outOfRange" })
          }
          // One open reply, mention reply or quote of a post on an account at a time, as the server keeps it.
          const open = targetPostId === null ?
            undefined :
            world.suggestions.find((record) =>
              record.suggestion.accountId === input.account && record.suggestion.targetPostId === targetPostId &&
              answersPost(record.suggestion.kind) && isOpen(record.suggestion.status)
            )
          if (open !== undefined) return yield* new Conflict({ reason: "openTarget", existingId: open.suggestion.id })

          const related = relatedOf(world, input.draft, targetPostId, now)
          if (dryRun === true) return new Created({ suggestion, related, saved: false })
          preview.act(createSuggestion(JSON.stringify(fresh)))
          return new Created({ suggestion: preview.world.suggestions[0]!.suggestion, related, saved: true })
        }),
      list: ({ query }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, query.account)
          const among = (value: string | undefined) => value?.split(",").map((each) => each.trim())
          const [statuses, kinds, priorities] = [among(query.status), among(query.kind), among(query.priority)]
          const items: ReadonlyArray<Suggestion> = preview.world.suggestions
            .map((record) => record.suggestion)
            .filter((suggestion) =>
              suggestion.accountId === query.account &&
              (statuses === undefined || statuses.includes(suggestion.status)) &&
              (kinds === undefined || kinds.includes(suggestion.kind)) &&
              (priorities === undefined || priorities.includes(suggestion.priority)) &&
              (query.since === undefined || suggestion.updatedAt.epochMilliseconds >= query.since.epochMilliseconds)
            )
            .sort((a, b) => b.createdAt.epochMilliseconds - a.createdAt.epochMilliseconds)
          return pageOf(items, query)
        }),
      feedback: ({ query }) =>
        Effect.gen(function*() {
          if (query.account !== undefined) yield* requireAccount(preview.world, query.account)
          const since = query.since ?? DateTime.makeUnsafe(Date.now() - FEEDBACK_WINDOW_MS)
          const rows = preview.world.suggestions.flatMap(({ suggestion, events }) =>
            query.account === undefined || suggestion.accountId === query.account
              ? events.flatMap((event) =>
                event.at.epochMilliseconds >= since.epochMilliseconds ? [{ event, suggestion }] : []
              )
              : []
          )
          return feedbackOf(since, rows)
        }),
      get: ({ params }) => Effect.map(findRecord(params.id), (record) => new SuggestionDetail(record)),
      edit: ({ params, payload }) =>
        Effect.gen(function*() {
          const suggestion = yield* find(params.id)
          if (payload.draft.kind !== suggestion.kind) {
            return yield* new InvalidRequest({ field: "draft", problem: "invalid" })
          }
          return yield* move(params.id, { _tag: "edit", draft: payload.draft })
        }),
      keep: ({ params }) => move(params.id, { _tag: "keep" }),
      schedule: ({ params, payload }) =>
        Effect.gen(function*() {
          const at = payload.at.epochMilliseconds
          const suggestion = yield* move(params.id, { _tag: "schedule", at })
          const times = originalsAround(preview.world, suggestion.accountId, at, suggestion.id)
          const { quietHours, timeZone } = preview.world.settings
          return new Scheduled({
            suggestion,
            warnings: scheduleWarnings(at, times, { timeZone, quietHours }, isOriginal(suggestion.kind))
          })
        }),
      unschedule: ({ params }) => move(params.id, { _tag: "unschedule" }),
      skip: ({ params, payload }) =>
        move(params.id, {
          _tag: "skip",
          reasons: payload.reasons,
          ...(payload.note === undefined ? {} : { note: payload.note })
        }),
      restore: ({ params }) => move(params.id, { _tag: "restore" }),
      // A note is never refused: the server takes one on any suggestion, whatever its status.
      note: ({ params, payload }) =>
        Effect.gen(function*() {
          yield* find(params.id)
          preview.act(moveSuggestion(params.id, JSON.stringify({ _tag: "note", text: payload.text } satisfies Move)))
          return yield* find(params.id)
        }),
      post: ({ params, payload }) =>
        Effect.gen(function*() {
          const suggestion = yield* find(params.id)
          const post = payload.postId === undefined ? undefined : yield* ownPost(suggestion, payload.postId)
          return yield* move(params.id, {
            _tag: "post",
            postId: payload.postId ?? null,
            ...(post === undefined ? {} : { postedAt: post.createdAt.epochMilliseconds }),
            match: { by: "owner", similarity: null, confidence: "sure" }
          })
        }),
      confirmPost: ({ params, payload }) =>
        Effect.gen(function*() {
          const suggestion = yield* find(params.id)
          const candidate = suggestion.match?.candidates?.find((each) => each.postId === payload.postId)
          if (suggestion.match === null || candidate === undefined) {
            return yield* new InvalidRequest({ field: "postId", problem: "notAllowed" })
          }
          const post = preview.world.posts.get(payload.postId)?.card.post
          return yield* move(params.id, {
            _tag: "post",
            postId: payload.postId,
            ...(post === undefined ? {} : { postedAt: post.createdAt.epochMilliseconds }),
            match: { by: suggestion.match.by, similarity: candidate.similarity, confidence: "sure" }
          })
        }),
      rejectPost: ({ params, payload }) => move(params.id, { _tag: "rejectPost", postId: payload.postId ?? null }),
      upload: ({ params, payload }) =>
        Effect.gen(function*() {
          const suggestion = yield* find(params.id)
          if (!isOpen(suggestion.status)) return yield* new Conflict({ reason: "statusNotAllowed" })
          if (payload.bytes > DRAFT_MEDIA[payload.contentType]) {
            return yield* new InvalidRequest({ field: "bytes", problem: "outOfRange" })
          }
          if (mediaOf(effectiveDraft(suggestion)).length >= DRAFT_MEDIA_COUNT) {
            return yield* new Conflict({ reason: "mediaLimit" })
          }
          const mediaId = previewId("media", nextNumber(preview.world)) as MediaId
          // Until the file arrives, the image is a placeholder; `uploads.ts` puts the file in its place.
          preview.update((world) => world.media.set(mediaId, photoOf("Uploading", 220)))
          return new MediaUpload({
            mediaId,
            url: `${UPLOAD_PREFIX}${mediaId}`,
            expiresAt: DateTime.makeUnsafe(Date.now() + 15 * 60_000)
          })
        }),
      confirmMedia: ({ params, payload }) =>
        Effect.gen(function*() {
          const suggestion = yield* find(params.id)
          const url = preview.world.media.get(params.mediaId)
          if (url === undefined) return yield* new InvalidRequest({ field: "mediaId", problem: "invalid" })
          // Replies, articles and video ideas hold no images; a thread only on the parts it has.
          const part = payload.part ?? 0
          if (withMedia(suggestion.draft, params.mediaId, part) === undefined) {
            return yield* new InvalidRequest({ field: "mediaId", problem: "notAllowed" })
          }
          preview.act(setSuggestionImage(params.id, params.mediaId, url, part))
          return yield* find(params.id)
        }),
      removeMedia: ({ params }) =>
        Effect.gen(function*() {
          const suggestion = yield* find(params.id)
          const held = [
            ...mediaOf(suggestion.draft),
            ...(suggestion.yourDraft === null ? [] : mediaOf(suggestion.yourDraft))
          ]
          if (!held.includes(params.mediaId)) return yield* new NotFound({ resource: "media", id: params.mediaId })
          preview.act(setSuggestionImage(params.id, params.mediaId, null, null))
        })
    })
  })
)
