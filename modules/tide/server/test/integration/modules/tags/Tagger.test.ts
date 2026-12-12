import { assert, describe, layer } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { and, eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { postTags } from "../../../../src/modules/tags/tables.ts"
import { Tagger } from "../../../../src/modules/tags/Tagger.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = "1257435621771141120" as XUserId
const BY = { kind: "model", job: "tagger", model: "claude-haiku-5-5" } as const
const TAGS = { hook: "a number", format: "take", topics: ["effect"], length: "short" } as const
// 21 of the account's own posts, newest first (`701` is the newest): two requests, of 20 and of 1.
const OWN = Array.from({ length: 21 }, (_, n) =>
  plainPost({
    id: `${721 - n}` as XPostId,
    authorId: ME,
    text: `Post ${721 - n}`,
    createdAt: DateTime.makeUnsafe(Date.UTC(2026, 11, 9) - n * 60_000)
  }))

layer(TestFeatures)("Tagger", (it) => {
  const owner = Effect.gen(function*() {
    const { user } = yield* ownerFixture
    const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
    yield* (yield* Accounts).identify(user.id, "envoy1084", ME)
    return { user, account }
  })
  const tagsOf = Effect.fnUntraced(function*(userId: string) {
    const rows = yield* (yield* Database).select({ id: postTags.xPostId, format: postTags.format, by: postTags.by })
      .from(postTags).where(eq(postTags.userId, userId as `user_${string}`)).orderBy(postTags.xPostId)
    return rows
  })

  describe("run", () => {
    it.effect("tags own posts without tags in groups of 20, and nobody else's", () =>
      Effect.gen(function*() {
        const { user } = yield* owner
        yield* savePosts(user.id, [...OWN, plainPost({ id: "800" as XPostId, authorId: "2" as XUserId })])
        yield* (yield* RecordedModel).answer(
          {
            job: "tagger",
            subject: "721",
            value: { items: OWN.slice(0, 20).map((post) => ({ id: post.id, ...TAGS })) }
          },
          { job: "tagger", subject: "701", value: { items: [{ id: "701", ...TAGS, format: "question" }] } }
        )

        const tagged = yield* (yield* Tagger).run(user.id)
        const rows = yield* tagsOf(user.id)

        assert.deepStrictEqual(
          [tagged, rows.length, rows[0], rows.at(-1)],
          [21, 21, { id: "701", format: "question", by: BY }, { id: "721", format: "take", by: BY }]
        )
      }))

    it.effect("never overwrites tags the owner set", () =>
      Effect.gen(function*() {
        const { user } = yield* owner
        const db = yield* Database
        yield* savePosts(user.id, [OWN[0]!, OWN[1]!])
        // The owner's tags on 721, as phase 08's correction writes them, from an older tagger.
        yield* db.insert(postTags).values({
          userId: user.id as `user_${string}`,
          xPostId: "721",
          ...TAGS,
          format: "story",
          by: { kind: "owner" },
          taggerVersion: 0,
          taggedAt: OWN[0]!.createdAt
        })
        yield* (yield* RecordedModel).answer({
          job: "tagger",
          subject: "720",
          value: { items: [{ id: "720", ...TAGS }, { id: "721", ...TAGS }] }
        })

        yield* (yield* Tagger).run(user.id)
        const [mine] = yield* db.select({ format: postTags.format, by: postTags.by }).from(postTags).where(and(
          eq(postTags.userId, user.id as `user_${string}`),
          eq(postTags.xPostId, "721")
        ))

        assert.deepStrictEqual(mine, { format: "story", by: { kind: "owner" } })
      }))

    it.effect("tags open suggestions without tags", () =>
      Effect.gen(function*() {
        const { user, account } = yield* owner
        const suggestions = yield* Suggestions
        const { suggestion } = yield* suggestions.create(
          user.id,
          { kind: "owner" },
          { account: account.id, kind: "post", draft: { kind: "post", text: "What made retries boring?" } },
          { dryRun: false }
        )
        yield* (yield* RecordedModel).answer({
          job: "tagger",
          subject: suggestion.id,
          value: { items: [{ id: suggestion.id, ...TAGS, format: "question" }] }
        })

        yield* (yield* Tagger).run(user.id)
        const after = (yield* suggestions.get(user.id, suggestion.id)).suggestion

        assert.deepStrictEqual(after.tags, { ...TAGS, format: "question" })
      }))
  })
})
