import type { UserId } from "@envoyos/tide-domain/Ids"
import { PostCard } from "@envoyos/tide-domain/library/PostCard"
import type { XPost } from "@envoyos/tide-domain/x/XPost"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import { and, eq, inArray, isNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { people } from "../people/tables.ts"
import { posts } from "./tables.ts"

/**
 * Posts as cards, the way every list shows them: each post with its author and the post it quotes, as the user's
 * captures last showed them. Read in two queries for any number of posts.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class PostCards extends Context.Service<PostCards, {
  /** The cards of `ids` that the user's captures hold, by post id; ids tide never saw or saw deleted are left out. */
  readonly cards: (userId: UserId, ids: ReadonlyArray<string>) => Effect.Effect<ReadonlyMap<string, PostCard>>
  /** Authors' and other people's profiles by X id. */
  readonly people: (userId: UserId, ids: ReadonlyArray<string>) => Effect.Effect<ReadonlyMap<string, XUser>>
}>()("@envoyos/tide-server/PostCards") {
  static readonly layer = Layer.effect(
    PostCards,
    Effect.gen(function*() {
      const db = yield* Database

      const profiles = Effect.fn("PostCards.people")(function*(userId: UserId, ids: ReadonlyArray<string>) {
        const wanted = [...new Set(ids)]
        if (wanted.length === 0) return new Map<string, XUser>()
        const rows = yield* db.select({ id: people.xUserId, profile: people.profile }).from(people).where(
          and(eq(people.userId, userId as `user_${string}`), inArray(people.xUserId, wanted))
        ).pipe(Effect.orDie)
        return new Map(rows.map((row) => [row.id, row.profile]))
      })

      const postsOf = (userId: UserId, ids: ReadonlyArray<string>) =>
        ids.length === 0
          ? Effect.succeed(new Map<string, XPost>())
          : db.select({ post: posts.post }).from(posts).where(and(
            eq(posts.userId, userId as `user_${string}`),
            inArray(posts.xPostId, [...new Set(ids)]),
            isNull(posts.deletedAt)
          )).pipe(Effect.map((rows) => new Map(rows.map((row) => [row.post.id as string, row.post]))), Effect.orDie)

      const cards = Effect.fn("PostCards.cards")(function*(userId: UserId, ids: ReadonlyArray<string>) {
        const found = yield* postsOf(userId, ids)
        const quotedIds = [...found.values()].flatMap((post) =>
          post.quoteOf === null || found.has(post.quoteOf) ? [] : [post.quoteOf]
        )
        const quoted = yield* postsOf(userId, quotedIds)
        const all = new Map([...found, ...quoted])
        const authors = yield* profiles(userId, [...all.values()].map((post) => post.authorId))

        return new Map([...found].map(([id, post]) => {
          const quote = post.quoteOf === null ? undefined : all.get(post.quoteOf)
          return [
            id,
            new PostCard({
              post,
              author: authors.get(post.authorId) ?? null,
              quoted: quote === undefined ? null : { post: quote, author: authors.get(quote.authorId) ?? null }
            })
          ]
        }))
      })

      return PostCards.of({ cards, people: profiles })
    })
  )
}
