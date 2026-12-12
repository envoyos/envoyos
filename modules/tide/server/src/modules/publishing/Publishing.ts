import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { AccountId, SuggestionId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import { MATCHING, matchOf } from "@envoyos/tide-domain/matching/Match"
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft, OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import {
  mediansOf,
  type Metrics,
  metricsOf,
  type Outcome,
  RELATIVE_WINDOW,
  relativeOf,
  stageOf
} from "@envoyos/tide-domain/suggestions/Outcome"
import { unescapeText, type XPost } from "@envoyos/tide-domain/x/XPost"
import { and, asc, eq, gte, inArray, isNull, lt, lte, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { postAnalytics } from "../analytics/tables.ts"
import { interactions } from "../engagement/tables.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { posts } from "../posts/tables.ts"
import { Posting } from "../suggestions/Posting.ts"
import { suggestionEvents, suggestions } from "../suggestions/tables.ts"
import { JudgeMatch } from "./MatchJudge.ts"

const MATCHED = { kind: "server", reason: "match" } as const
const STAGES = ["none", "h24", "h72"] as const

/** A post's text as X shows it: without a reply's leading mentions or a trailing media link, unescaped. */
const shownText = (post: XPost) =>
  unescapeText([...post.text].slice(post.displayRange[0], post.displayRange[1]).join(""))

/** What a post is compared with for its outcome: replies with replies, quotes with quotes, originals with originals. */
const classOf = (post: { readonly replyTo: unknown; readonly quoteOf: unknown }) =>
  post.replyTo !== null ? "reply" : post.quoteOf !== null ? "quote" : "original"

const classOfKind = (kind: SuggestionKind) =>
  kind === "reply" || kind === "mentionReply" ? "reply" : kind === "quote" ? "quote" : "original"

/**
 * The loop's last steps, run after each capture is parsed. Posts the user's verified accounts made are matched to the
 * suggestions they came from (`matchOf`): by the post they answer, else by their text; a sure match is posted, an
 * unsure one keeps its candidates for the owner. Analytics of a posted suggestion's post fill its outcome at 24 and 72
 * hours, against the account's median for the same kind of post. Only the capturing user's rows are read.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Publishing extends Context.Service<Publishing, {
  /** Matches the accounts' posts (from one capture) to their suggestions. Returns the suggestions posted. */
  readonly posted: (userId: UserId, own: ReadonlyArray<XPost>) => Effect.Effect<ReadonlyArray<SuggestionId>>
  /** Fills posted suggestions' outcomes from the analytics of their posts (from one capture). */
  readonly analysed: (
    userId: UserId,
    points: ReadonlyArray<{
      readonly accountId: AccountId
      readonly xPostId: string
      readonly capturedAt: DateTime.Utc
      readonly metrics: Readonly<Record<string, number>>
    }>
  ) => Effect.Effect<void>
}>()("@envoyos/tide-server/Publishing") {
  static readonly layer = Layer.effect(
    Publishing,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const posting = yield* Posting
      const engine = yield* WorkflowEngine.WorkflowEngine
      const live = yield* LiveEvents

      // The account's own replies under `post`, each answering the one before: a thread's later parts, oldest first.
      const chainOf = Effect.fnUntraced(function*(userId: UserId, post: XPost, own: ReadonlyArray<XPost>) {
        const stored = yield* db.select({ post: posts.post }).from(posts).where(and(
          eq(posts.userId, userId as `user_${string}`),
          eq(posts.authorXUserId, post.authorId),
          sql`${posts.post}->>'conversationId' = ${post.id}`
        )).pipe(Effect.orDie)
        const pool = [...own, ...stored.map((row) => row.post)].filter((other) => other.authorId === post.authorId)
          .sort((a, b) => a.createdAt.epochMilliseconds - b.createdAt.epochMilliseconds)
        const chain: Array<string> = []
        for (let at = pool.find((other) => other.replyTo?.postId === post.id); at !== undefined;) {
          const current: XPost = at
          chain.push(shownText(current))
          at = pool.find((other) => other.replyTo?.postId === current.id)
        }
        return chain
      })

      const posted = Effect.fn("Publishing.posted")(function*(userId: UserId, own: ReadonlyArray<XPost>) {
        if (own.length === 0) return []
        const owner = userId as `user_${string}`
        const byAuthor = new Map(
          (yield* accounts.list(userId)).flatMap((account) =>
            account.xUserId === null || account.verifiedAt === null
              ? []
              : [[account.xUserId as string, account.id] as const]
          )
        )
        const linked = new Set((yield* db.select({ id: suggestions.postedPostId }).from(suggestions).where(and(
          eq(suggestions.userId, owner),
          inArray(suggestions.postedPostId, own.map((post) => post.id))
        )).pipe(Effect.orDie)).map((row) => row.id))

        const matched: Array<SuggestionId> = []
        for (const post of [...own].sort((a, b) => a.createdAt.epochMilliseconds - b.createdAt.epochMilliseconds)) {
          const account = byAuthor.get(post.authorId)
          if (account === undefined || linked.has(post.id) || post.repostOf !== null) continue

          // Open suggestions, and posted ones the owner said were posted with no post yet, made around the post.
          const candidates = yield* db.select().from(suggestions).where(and(
            eq(suggestions.userId, owner),
            eq(suggestions.accountId, account as `account_${string}`),
            or(
              inArray(suggestions.status, [...OpenStatus.literals]),
              and(eq(suggestions.status, "posted"), isNull(suggestions.postedPostId))
            ),
            gte(suggestions.createdAt, DateTime.subtractDuration(post.createdAt, MATCHING.window)),
            lte(suggestions.createdAt, DateTime.addDuration(post.createdAt, MATCHING.lead))
          )).pipe(Effect.orDie)
          if (candidates.length === 0) continue
          const rejected = yield* db.select({ id: suggestionEvents.suggestionId, data: suggestionEvents.data }).from(
            suggestionEvents
          ).where(and(
            eq(suggestionEvents.userId, owner),
            eq(suggestionEvents.kind, "unposted"),
            inArray(suggestionEvents.suggestionId, candidates.map((row) => row.id))
          )).pipe(Effect.orDie)

          const verdict = matchOf(
            {
              id: post.id,
              text: shownText(post),
              replyTo: post.replyTo?.postId ?? null,
              quoteOf: post.quoteOf,
              articleTitle: post.article?.title ?? null,
              at: post.createdAt.epochMilliseconds,
              chain: yield* chainOf(userId, post, own)
            },
            candidates.map((row) => ({
              id: row.id as SuggestionId,
              kind: row.kind,
              draft: effectiveDraft(row),
              targetPostId: row.targetPostId as XPostId | null,
              createdAt: row.createdAt.epochMilliseconds,
              postedWithoutPost: row.status === "posted"
            })),
            new Set(rejected.flatMap(({ data, id }) => data.kind === "unposted" ? [`${id} ${data.postId}`] : []))
          )

          if (verdict._tag === "Unsure") {
            for (const candidate of verdict.candidates) {
              yield* posting.markUnsure(userId, candidate.id, [{ postId: post.id, similarity: candidate.similarity }])
              // The server's model judges it once; what it isn't sure of waits for the owner.
              yield* JudgeMatch.execute({ userId, suggestionId: candidate.id, candidates: post.id }, { discard: true })
                .pipe(
                  Effect.provideService(WorkflowEngine.WorkflowEngine, engine)
                )
            }
          }
          if (verdict._tag !== "Sure") continue
          yield* posting.post(userId, MATCHED, verdict.id, {
            postId: post.id,
            postedAt: post.createdAt,
            match: verdict.match
          }).pipe(
            Effect.andThen(live.publish(
              userId,
              LiveEvent.cases.SuggestionPosted.make({ accountId: account, suggestionId: verdict.id, postId: post.id })
            )),
            Effect.andThen(Effect.sync(() => matched.push(verdict.id))),
            // Moved meanwhile (skipped, posted by hand): left as it is.
            Effect.catchTags({ Conflict: () => Effect.void, NotFound: () => Effect.void })
          )
        }
        return matched
      })

      // The account's own posts of `kind`'s class made in the 28 days before `postedAt`, each at `stage`.
      const comparableOf = Effect.fnUntraced(function*(
        userId: UserId,
        accountId: AccountId,
        postedPostId: string,
        kind: SuggestionKind,
        postedAt: DateTime.Utc,
        stage: "h24" | "h72"
      ) {
        const owner = userId as `user_${string}`
        const account = yield* accounts.get(userId, accountId).pipe(Effect.orDie)
        if (account.xUserId === null) return []
        const earlier = (yield* db.select({ post: posts.post }).from(posts).where(and(
          eq(posts.userId, owner),
          eq(posts.authorXUserId, account.xUserId),
          gte(posts.createdAt, DateTime.subtractDuration(postedAt, RELATIVE_WINDOW)),
          lt(posts.createdAt, postedAt)
        )).pipe(Effect.orDie)).map((row) => row.post).filter((post) =>
          post.id !== postedPostId && post.repostOf === null && classOf(post) === classOfKind(kind)
        )
        if (earlier.length === 0) return []
        const points = yield* db.select().from(postAnalytics).where(and(
          eq(postAnalytics.userId, owner),
          eq(postAnalytics.accountId, accountId as `account_${string}`),
          inArray(postAnalytics.xPostId, earlier.map((post) => post.id))
        )).orderBy(asc(postAnalytics.capturedAt)).pipe(Effect.orDie)
        return earlier.flatMap((post): ReadonlyArray<Metrics> => {
          const point = points.find((each) =>
            each.xPostId === post.id && stageOf(post.createdAt, each.capturedAt) === stage
          )
          return point === undefined ? [] : [metricsOf(point.metrics, post.counts)]
        })
      })

      const analysed = Effect.fn("Publishing.analysed")(function*(
        userId: UserId,
        points: ReadonlyArray<{
          readonly accountId: AccountId
          readonly xPostId: string
          readonly capturedAt: DateTime.Utc
          readonly metrics: Readonly<Record<string, number>>
        }>
      ) {
        if (points.length === 0) return
        const owner = userId as `user_${string}`
        const posted = yield* db.select({ suggestion: suggestions, post: posts.post }).from(suggestions).innerJoin(
          posts,
          and(eq(posts.userId, suggestions.userId), eq(posts.xPostId, suggestions.postedPostId))
        ).where(and(
          eq(suggestions.userId, owner),
          eq(suggestions.status, "posted"),
          inArray(suggestions.postedPostId, points.map((point) => point.xPostId as XPostId))
        )).pipe(Effect.orDie)

        for (const { post, suggestion } of posted) {
          const postedAt = suggestion.postedAt ?? post.createdAt
          const latest = points.filter((point) => point.xPostId === suggestion.postedPostId)
            .toSorted((a, b) => b.capturedAt.epochMilliseconds - a.capturedAt.epochMilliseconds)[0]
          if (latest === undefined) continue
          const stage = stageOf(postedAt, latest.capturedAt)
          const filled = suggestion.outcome?.h72 !== undefined
            ? "h72"
            : suggestion.outcome?.h24 !== undefined
            ? "h24"
            : "none"
          if (stage === "none" || STAGES.indexOf(stage) <= STAGES.indexOf(filled)) continue

          const metrics = metricsOf(latest.metrics, post.counts)
          const comparable = yield* comparableOf(
            userId,
            suggestion.accountId as AccountId,
            post.id,
            suggestion.kind,
            postedAt,
            stage
          )
          const answered = suggestion.targetAuthorId === null || classOfKind(suggestion.kind) !== "reply"
            ? undefined
            : yield* db.select({ kind: interactions.kind }).from(interactions).where(and(
              eq(interactions.userId, owner),
              eq(interactions.accountId, suggestion.accountId),
              eq(interactions.xUserId, suggestion.targetAuthorId),
              eq(interactions.xPostId, post.id),
              inArray(interactions.kind, ["replied", "liked"])
            )).pipe(Effect.orDie)
          const outcome: Outcome = {
            ...(suggestion.outcome?.h24 === undefined ? {} : { h24: suggestion.outcome.h24 }),
            [stage]: metrics,
            final: stage === "h72",
            relative: relativeOf(metrics, mediansOf(comparable)),
            ...(answered === undefined ? {} : {
              replyOutcome: {
                authorReplied: answered.some((row) => row.kind === "replied"),
                authorLiked: answered.some((row) => row.kind === "liked")
              }
            })
          }
          yield* posting.measure(userId, suggestion.id as SuggestionId, outcome)
        }
      })

      return Publishing.of({ posted, analysed })
    })
  )
}
