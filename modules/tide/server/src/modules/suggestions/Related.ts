import { Related as RelatedFacts } from "@envoyos/tide-domain/api/SuggestionsApi"
import type { AccountId, SuggestionId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import { similarity } from "@envoyos/tide-domain/matching/Similarity"
import { type Draft, textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { ageLabel } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft, OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { postMetrics, posts } from "../posts/tables.ts"
import { suggestions } from "./tables.ts"

/** What counts as alike, how many of each are listed, and how far back the accounts' posts are read. */
const ALIKE = 0.5
const LISTED = 5
const POSTED_WINDOW = Duration.days(60)

const closest = <A extends { readonly similarity: number }>(items: ReadonlyArray<A>) =>
  items.filter((item) => item.similarity >= ALIKE).toSorted((a, b) => b.similarity - a.similarity).slice(0, LISTED)

/**
 * The facts a new suggestion is answered with, for its author to weigh (nothing is refused for its content): open
 * suggestions alike on any of the user's accounts, the accounts' own posts alike from the last 60 days, and the age and
 * reply count of the post it answers.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Related extends Context.Service<Related, {
  readonly of: (
    userId: UserId,
    suggestion: { readonly draft: Draft; readonly targetPostId: XPostId | null }
  ) => Effect.Effect<RelatedFacts>
}>()("@envoyos/tide-server/Related") {
  static readonly layer = Layer.effect(
    Related,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts

      const of = Effect.fn("Related.of")(function*(
        userId: UserId,
        suggestion: { readonly draft: Draft; readonly targetPostId: XPostId | null }
      ) {
        const owner = userId as `user_${string}`
        const now = yield* DateTime.now
        const text = textOf(suggestion.draft)

        const open = yield* db.select({
          id: suggestions.id,
          kind: suggestions.kind,
          accountId: suggestions.accountId,
          draft: suggestions.draft,
          yourDraft: suggestions.yourDraft
        }).from(suggestions).where(and(
          eq(suggestions.userId, owner),
          inArray(suggestions.status, [...OpenStatus.literals])
        )).pipe(Effect.orDie)

        const byAuthor = new Map(
          (yield* accounts.list(userId)).flatMap((account) =>
            account.xUserId === null ? [] : [[account.xUserId as string, account.id] as const]
          )
        )
        const own = byAuthor.size === 0 ? [] : yield* db.select({
          id: posts.xPostId,
          author: posts.authorXUserId,
          text: posts.text,
          at: posts.createdAt
        }).from(posts).where(and(
          eq(posts.userId, owner),
          inArray(posts.authorXUserId, [...byAuthor.keys()]),
          gte(posts.createdAt, DateTime.subtractDuration(now, POSTED_WINDOW)),
          sql`${posts.post}->'repostOf' = 'null'::jsonb`
        )).pipe(Effect.orDie)

        const [target] = suggestion.targetPostId === null ? [] : yield* db.select({ at: posts.createdAt }).from(posts)
          .where(and(eq(posts.userId, owner), eq(posts.xPostId, suggestion.targetPostId))).pipe(Effect.orDie)
        const [counts] = suggestion.targetPostId === null ? [] : yield* db.select({ replies: postMetrics.replies })
          .from(postMetrics).where(and(eq(postMetrics.userId, owner), eq(postMetrics.xPostId, suggestion.targetPostId)))
          .orderBy(desc(postMetrics.capturedAt)).limit(1).pipe(Effect.orDie)

        return new RelatedFacts({
          similarOpen: closest(open.map((row) => ({
            id: row.id as SuggestionId,
            kind: row.kind,
            accountId: row.accountId as AccountId,
            similarity: similarity(text, textOf(effectiveDraft(row)))
          }))),
          similarPosted: closest(own.map((post) => ({
            postId: post.id as XPostId,
            accountId: byAuthor.get(post.author)!,
            at: post.at,
            similarity: similarity(text, post.text)
          }))),
          targetAge: target === undefined ? null : ageLabel(now.epochMilliseconds - target.at.epochMilliseconds),
          targetReplies: counts?.replies ?? null
        })
      })

      return Related.of({ of })
    })
  )
}
