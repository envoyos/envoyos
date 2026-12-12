import { InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { PostTags, type PostTagsInput, TAGGER_VERSION } from "@envoyos/tide-domain/tags/Tags"
import { and, eq, inArray, isNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { posts } from "../posts/tables.ts"
import { postTags } from "./tables.ts"

const OWNER = { kind: "owner" } as const

/**
 * The accounts' own posts' tags as the owner sets them: a correction is kept as the owner's, and the nightly tagger never
 * overwrites it.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Tags extends Context.Service<Tags, {
  /** Sets one post's tags; a post that isn't by one of the user's verified accounts is `NotFound`. */
  readonly correct: (
    userId: UserId,
    postId: string,
    input: PostTagsInput
  ) => Effect.Effect<PostTags, NotFound | InvalidRequest>
}>()("@envoyos/tide-server/Tags") {
  static readonly layer = Layer.effect(
    Tags,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts

      const correct = Effect.fn("Tags.correct")(function*(userId: UserId, postId: string, input: PostTagsInput) {
        const owner = userId as `user_${string}`
        const own = (yield* accounts.list(userId)).flatMap((account) =>
          account.verifiedAt === null || account.xUserId === null ? [] : [account.xUserId as string]
        )
        const [post] = own.length === 0 ? [] : yield* db.select({ id: posts.xPostId }).from(posts).where(and(
          eq(posts.userId, owner),
          eq(posts.xPostId, postId),
          inArray(posts.authorXUserId, own),
          isNull(posts.deletedAt)
        )).pipe(Effect.orDie)
        if (post === undefined) return yield* new NotFound({ resource: "post", id: postId })

        const [stored] = yield* db.select().from(postTags).where(
          and(eq(postTags.userId, owner), eq(postTags.xPostId, postId))
        ).pipe(Effect.orDie)
        const hook = input.hook ?? stored?.hook
        const format = input.format ?? stored?.format
        const topics = input.topics ?? stored?.topics
        const length = input.length ?? stored?.length
        if (hook === undefined) return yield* new InvalidRequest({ field: "hook", problem: "missing" })
        if (format === undefined) return yield* new InvalidRequest({ field: "format", problem: "missing" })
        if (topics === undefined) return yield* new InvalidRequest({ field: "topics", problem: "missing" })
        if (length === undefined) return yield* new InvalidRequest({ field: "length", problem: "missing" })

        const row = {
          hook,
          format,
          topics,
          length,
          by: OWNER,
          taggerVersion: TAGGER_VERSION,
          taggedAt: yield* DateTime.now
        }
        yield* db.insert(postTags).values({ userId: owner, xPostId: postId, ...row }).onConflictDoUpdate({
          target: [postTags.userId, postTags.xPostId],
          set: row
        }).pipe(Effect.orDie)
        return new PostTags({ hook, format, topics: [...topics], length, byOwner: true, taggedAt: row.taggedAt })
      })

      return Tags.of({ correct })
    })
  )
}
