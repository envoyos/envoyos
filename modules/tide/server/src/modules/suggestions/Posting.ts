import { type Conflict, InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, SuggestionId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import type { Match } from "@envoyos/tide-domain/matching/Match"
import type { Origin } from "@envoyos/tide-domain/Origin"
import { isOpen, lastOpenStatus, OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Outcome } from "@envoyos/tide-domain/suggestions/Outcome"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { and, asc, eq, inArray } from "drizzle-orm"
import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { posts } from "../posts/tables.ts"
import { owned, SuggestionMoves } from "./SuggestionMoves.ts"
import { suggestionEvents, suggestions } from "./tables.ts"

const TARGET_DELETED: Origin = { kind: "server", reason: "targetDeleted" }

/**
 * What a posted suggestion became: its post (none yet when the owner says so first), when, and how it matched.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PostedAs {
  readonly postId: XPostId | null
  readonly postedAt: DateTime.Utc | null
  readonly match: Match
  /** Why the agent confirmed it, kept on the event. */
  readonly why?: string | undefined
}

/**
 * The moves the matcher and the owner share: a suggestion posted (by a sure match, or the owner's "I posted it" with
 * or without the post, a later match filling the post in), an unsure match's candidates kept, confirmed or rejected,
 * and its outcome filled stage by stage. A rejected pair is kept in its `unposted` event and never matched again.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Posting extends Context.Service<Posting, {
  readonly post: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    post: PostedAs
  ) => Effect.Effect<Suggestion, NotFound | Conflict>
  /** Keeps candidates for an unsure match on an open suggestion; its status doesn't change. */
  readonly markUnsure: (
    userId: UserId,
    id: SuggestionId,
    candidates: ReadonlyArray<{ readonly postId: XPostId; readonly similarity: number }>
  ) => Effect.Effect<void>
  /** Confirms one of an unsure match's candidates: posted with it, surely. */
  readonly confirmPost: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    postId: XPostId,
    why?: string
  ) => Effect.Effect<Suggestion, NotFound | Conflict | InvalidRequest>
  /**
   * "Not this post": a posted suggestion goes back to its last open status, or an unsure candidate is dropped. `null`
   * undoes an "I posted it" that has no post yet. A delayed "No" on a candidate must never undo a confirmed post.
   */
  readonly rejectPost: (
    userId: UserId,
    by: Origin,
    id: SuggestionId,
    postId: XPostId | null,
    only?: "candidate"
  ) => Effect.Effect<Suggestion, NotFound | Conflict>
  /** Fills a posted suggestion's outcome, with a `measured` event when a stage newly fills. */
  readonly measure: (userId: UserId, id: SuggestionId, outcome: Outcome) => Effect.Effect<void>
  /**
   * Withdraws every open suggestion that answers one of these posts, deleted on X: nothing is left to answer. Withdrawn
   * from any open status (the lifecycle lets only a proposal be withdrawn by its author), with why. Returns how many.
   */
  readonly targetsDeleted: (userId: UserId, postIds: ReadonlyArray<string>) => Effect.Effect<number>
}>()("@envoyos/tide-server/Posting") {
  static readonly layer = Layer.effect(
    Posting,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const { move } = yield* SuggestionMoves

      const rowOf = Effect.fnUntraced(function*(userId: UserId, id: SuggestionId) {
        const [row] = yield* db.select().from(suggestions).where(owned(userId, id)).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "suggestion", id })
        return row
      })

      const post = Effect.fn("Posting.post")(
        function*(userId: UserId, by: Origin, id: SuggestionId, as: PostedAs, only?: "candidate") {
          const row = yield* rowOf(userId, id)
          let postedAt = as.postedAt
          // Only a post the suggestion's own account made can be what it became.
          if (by.kind === "owner" && as.postId !== null) {
            const account = yield* accounts.get(userId, row.accountId as AccountId).pipe(Effect.orDie)
            const [made] = yield* db.select({ at: posts.createdAt }).from(posts).where(and(
              eq(posts.userId, userId as `user_${string}`),
              eq(posts.xPostId, as.postId),
              eq(posts.authorXUserId, account.xUserId ?? "")
            )).pipe(Effect.orDie)
            if (made === undefined) return yield* new NotFound({ resource: "post", id: as.postId })
            postedAt ??= made.at
          }

          return yield* move(userId, by, id, {
            to: () => "posted",
            // Posted first by the owner, then the post found: filled in, the owner's event kept.
            allowed: (current) =>
              only === "candidate"
                ? isOpen(current.status) &&
                  current.match?.candidates?.some((candidate) => candidate.postId === as.postId) === true
                : isOpen(current.status) ||
                  (current.status === "posted" && current.postedPostId === null && as.postId !== null),
            changes: (_, now) => ({ postedPostId: as.postId, postedAt: postedAt ?? now, match: as.match }),
            event: () => ({
              kind: "posted",
              postId: as.postId,
              match: as.match,
              ...(as.why === undefined ? {} : { why: as.why })
            })
          })
        }
      )

      const markUnsure = Effect.fn("Posting.markUnsure")(function*(
        userId: UserId,
        id: SuggestionId,
        candidates: ReadonlyArray<{ readonly postId: XPostId; readonly similarity: number }>
      ) {
        yield* move(userId, { kind: "server", reason: "match" }, id, {
          to: (row) => row.status,
          allowed: (row) => isOpen(row.status),
          changes: (row) => {
            const kept = (row.match?.candidates ?? []).filter((old) =>
              !candidates.some((candidate) => candidate.postId === old.postId)
            )
            return {
              match: {
                by: row.kind === "thread" ? "thread" : "text",
                similarity: null,
                confidence: "unsure",
                candidates: [...kept, ...candidates]
              }
            }
          },
          event: () => undefined
        }).pipe(
          // Gone or moved meanwhile: nothing to mark.
          Effect.catchTags({ NotFound: () => Effect.void, Conflict: () => Effect.void })
        )
      })

      const confirmPost = Effect.fn("Posting.confirmPost")(
        function*(userId: UserId, by: Origin, id: SuggestionId, postId: XPostId, why?: string) {
          const row = yield* rowOf(userId, id)
          const candidate = row.match?.candidates?.find((each) => each.postId === postId)
          if (row.match === null || candidate === undefined) {
            return yield* new InvalidRequest({ field: "postId", problem: "notAllowed" })
          }
          const [made] = yield* db.select({ at: posts.createdAt }).from(posts).where(
            and(eq(posts.userId, userId as `user_${string}`), eq(posts.xPostId, postId))
          ).pipe(Effect.orDie)
          return yield* post(userId, by, id, {
            postId,
            postedAt: made?.at ?? null,
            match: { by: row.match.by, similarity: candidate.similarity, confidence: "sure" },
            why
          }, "candidate")
        }
      )

      const rejectPost = Effect.fn("Posting.rejectPost")(
        function*(userId: UserId, by: Origin, id: SuggestionId, postId: XPostId | null, only?: "candidate") {
          const events = yield* db.select({ data: suggestionEvents.data }).from(suggestionEvents).where(and(
            eq(suggestionEvents.userId, userId as `user_${string}`),
            eq(suggestionEvents.suggestionId, id as `suggestion_${string}`)
          )).orderBy(asc(suggestionEvents.at), asc(suggestionEvents.id)).pipe(Effect.orDie)
          const back = lastOpenStatus(events)

          return yield* move(userId, by, id, {
            to: (row) => row.status === "posted" ? back : row.status,
            allowed: (row) =>
              (only !== "candidate" && row.status === "posted" && row.postedPostId === postId) ||
              (isOpen(row.status) && postId !== null &&
                row.match?.candidates?.some((each) => each.postId === postId) === true),
            changes: (row) => {
              if (row.status === "posted") return { postedPostId: null, postedAt: null, match: null, outcome: null }
              const left = row.match!.candidates!.filter((each) => each.postId !== postId)
              return { match: left.length === 0 ? null : { ...row.match!, candidates: left } }
            },
            event: (before) => ({ kind: "unposted", postId, to: before.status === "posted" ? back : null })
          })
        }
      )

      const measure = Effect.fn("Posting.measure")(function*(userId: UserId, id: SuggestionId, outcome: Outcome) {
        yield* move(userId, { kind: "server", reason: "measure" }, id, {
          to: () => "posted",
          allowed: (row) => row.status === "posted",
          changes: () => ({ outcome }),
          // One event a stage, however many captures see it.
          event: (before) =>
            (outcome.h24 !== undefined && before.outcome?.h24 === undefined) ||
              (outcome.h72 !== undefined && before.outcome?.h72 === undefined)
              ? { kind: "measured", outcome }
              : undefined
        }).pipe(Effect.catchTags({ NotFound: () => Effect.void, Conflict: () => Effect.void }))
      })

      const targetsDeleted = Effect.fn("Posting.targetsDeleted")(
        function*(userId: UserId, postIds: ReadonlyArray<string>) {
          if (postIds.length === 0) return 0
          const open = yield* db.select({ id: suggestions.id }).from(suggestions).where(and(
            eq(suggestions.userId, userId as `user_${string}`),
            inArray(suggestions.targetPostId, [...postIds]),
            inArray(suggestions.status, [...OpenStatus.literals])
          )).pipe(Effect.orDie)
          for (const { id } of open) {
            yield* move(userId, TARGET_DELETED, id as SuggestionId, {
              to: () => "withdrawn",
              allowed: (row) => isOpen(row.status),
              event: () => ({ kind: "withdrawn", why: "The post it answers was deleted on X." })
            }).pipe(Effect.catchTags({ NotFound: () => Effect.void, Conflict: () => Effect.void }))
          }
          return open.length
        }
      )

      return Posting.of({ post, markUnsure, confirmPost, rejectPost, measure, targetsDeleted })
    })
  )
}
