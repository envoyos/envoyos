import { TideApi } from "@envoyos/tide-domain/Api"
import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { Priority, SuggestionStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Schema from "effect/Schema"
import { requestOwner, requireScope } from "../auth/Authentication.ts"
import { Posting } from "./Posting.ts"
import { SuggestionFeedback } from "./SuggestionFeedback.ts"
import { SuggestionMedia } from "./SuggestionMedia.ts"
import { Suggestions } from "./Suggestions.ts"

/** Feedback reads this far back when the query names no time. */
const FEEDBACK_WINDOW = Duration.days(7)

// A comma list in a query (`status=proposed,kept`) as values of `schema`; `InvalidRequest` on any it doesn't know.
const listOf = <S extends Schema.Codec<string, string, never, never>>(schema: S, field: string, value?: string) =>
  value === undefined ? Effect.succeed(undefined) : Schema.decodeUnknownEffect(Schema.Array(schema))(
    value.split(",").map((each) => each.trim())
  ).pipe(Effect.mapError(() => new InvalidRequest({ field, problem: "invalid" })))

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SuggestionsHandlers = HttpApiBuilder.group(
  TideApi,
  "suggestions",
  Effect.fn(function*(handlers) {
    const lifecycle = yield* Suggestions
    const posting = yield* Posting
    const media = yield* SuggestionMedia
    const feedback = yield* SuggestionFeedback
    const writer = Effect.zip(requireScope("write"), requestOwner)

    return handlers.handleAll({
      create: Effect.fn(function*({ payload: { dryRun, ...input } }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.create(user.id, owner, input, { dryRun: dryRun ?? false })
      }),
      list: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* lifecycle.list(user.id, {
          account: query.account,
          statuses: yield* listOf(SuggestionStatus, "status", query.status),
          kinds: yield* listOf(SuggestionKind, "kind", query.kind),
          priorities: yield* listOf(Priority, "priority", query.priority),
          changedSince: query.since,
          pageSize: query.pageSize,
          pageToken: query.pageToken
        })
      }),
      feedback: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        const since = query.since ?? DateTime.subtractDuration(yield* DateTime.now, FEEDBACK_WINDOW)
        return yield* feedback.feedback(user.id, { since, account: query.account })
      }),
      get: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* lifecycle.get(user.id, params.id)
      }),
      edit: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.edit(user.id, owner, params.id, payload.draft)
      }),
      keep: Effect.fn(function*({ params }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.keep(user.id, owner, params.id)
      }),
      schedule: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.schedule(user.id, owner, params.id, payload.at)
      }),
      unschedule: Effect.fn(function*({ params }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.unschedule(user.id, owner, params.id)
      }),
      skip: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.skip(user.id, owner, params.id, payload.reasons, payload.note)
      }),
      restore: Effect.fn(function*({ params }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.restore(user.id, owner, params.id)
      }),
      note: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* lifecycle.note(user.id, owner, params.id, payload.text)
      }),
      post: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* posting.post(user.id, owner, params.id, {
          postId: payload.postId ?? null,
          postedAt: null,
          match: { by: "owner", similarity: null, confidence: "sure" }
        })
      }),
      confirmPost: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* posting.confirmPost(user.id, owner, params.id, payload.postId)
      }),
      rejectPost: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* posting.rejectPost(user.id, owner, params.id, payload.postId ?? null)
      }),
      upload: Effect.fn(function*({ params, payload }) {
        const user = yield* requireScope("write")
        return yield* media.upload(user.id, params.id, payload)
      }),
      confirmMedia: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* media.confirm(user.id, owner, params.id, params.mediaId, payload.part ?? 0)
      }),
      removeMedia: Effect.fn(function*({ params }) {
        const user = yield* requireScope("write")
        yield* media.remove(user.id, params.id, params.mediaId)
      })
    })
  })
)
