import { assert, describe, layer } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Publishing } from "../../../../src/modules/publishing/Publishing.ts"
import { Posting } from "../../../../src/modules/suggestions/Posting.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { readOf, responseRecord } from "../../../fixtures/Captures.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest, savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// The `CreateTweet` fixture: @sample123 replying "doing this now" to a post.
const ME = { id: "1000000000000000001", handle: "sample123" }
const REPLY = readOf([responseRecord("CreateTweet")]).posts[0]!.post
const TARGET = "2130361566247735634" as XPostId
const OWNER = { kind: "owner" } as const
const SAVE = { dryRun: false }

// One of @sample123's own posts, `hours` after the test clock's start.
const ownPost = (id: string, text: string, hours: number) =>
  plainPost({
    id: id as XPostId,
    authorId: ME.id as XUserId,
    text,
    displayRange: [0, [...text].length],
    conversationId: id as XPostId,
    createdAt: DateTime.makeUnsafe(hours * 3_600_000)
  })

layer(TestFeatures)("Publishing", (it) => {
  describe("posted", () => {
    it.effect("a reply posted in other words: posted, by its target", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        // The capture verifies the account and holds its reply; matched as if posted an hour after the clock's start.
        yield* ingest(user.id, [responseRecord("CreateTweet", { viewer: ME })])
        yield* savePosts(user.id, [plainPost({ id: TARGET, createdAt: yield* DateTime.now })])
        const { suggestion } = yield* lifecycle.create(user.id, OWNER, {
          account: account.id,
          kind: "reply",
          draft: { kind: "reply", angle: "Say you're trying it today" },
          targetPostId: TARGET
        }, SAVE)

        yield* (yield* Publishing).posted(user.id, [
          new XPost({ ...REPLY, createdAt: DateTime.addDuration(yield* DateTime.now, Duration.hours(1)) })
        ])
        const posted = (yield* lifecycle.get(user.id, suggestion.id)).suggestion

        assert.deepStrictEqual(
          [posted.status, posted.postedPostId, posted.match?.by, posted.match?.confidence],
          ["posted", REPLY.id, "target", "sure"]
        )
      }))

    it.effect("said posted by the owner first, then its post captured: the post filled in, the owner's event kept", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        yield* ingest(user.id, [responseRecord("CreateTweet", { viewer: ME })])
        const text = "Typed errors made our retries boring in the best way possible"
        const { suggestion } = yield* lifecycle.create(user.id, OWNER, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text }
        }, SAVE)
        yield* (yield* Posting).post(user.id, OWNER, suggestion.id, {
          postId: null,
          postedAt: null,
          match: { by: "owner", similarity: null, confidence: "sure" }
        })

        yield* (yield* Publishing).posted(user.id, [ownPost("500", text, 1)])
        const detail = yield* lifecycle.get(user.id, suggestion.id)

        assert.deepStrictEqual(
          [detail.suggestion.status, detail.suggestion.postedPostId, detail.suggestion.match],
          ["posted", "500", { by: "text", similarity: 1, confidence: "sure" }]
        )
        assert.deepStrictEqual(detail.events.map((event) => [event.data.kind, event.by.kind]), [
          ["created", "owner"],
          ["posted", "owner"],
          ["posted", "server"]
        ])
      }))

    it.effect("said posted by the owner with no post, then undone: back to kept", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const posting = yield* Posting
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        const { suggestion } = yield* lifecycle.create(user.id, OWNER, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Undo is a feature, not an apology" }
        }, SAVE)
        yield* lifecycle.keep(user.id, OWNER, suggestion.id)
        yield* posting.post(user.id, OWNER, suggestion.id, {
          postId: null,
          postedAt: null,
          match: { by: "owner", similarity: null, confidence: "sure" }
        })

        const undone = yield* posting.rejectPost(user.id, OWNER, suggestion.id, null)
        const events = (yield* lifecycle.get(user.id, suggestion.id)).events

        assert.deepStrictEqual(
          [undone.status, undone.postedPostId, undone.match, events.at(-1)?.data],
          ["kept", null, null, { kind: "unposted", postId: null, to: "kept" }]
        )
      }))

    it.effect("a post half rewritten: unsure; rejected: back to its candidates' none, never matched again", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const publishing = yield* Publishing
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        yield* ingest(user.id, [responseRecord("CreateTweet", { viewer: ME })])
        const { suggestion } = yield* lifecycle.create(user.id, OWNER, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "Typed errors made our retries boring and very calm" }
        }, SAVE)
        yield* lifecycle.keep(user.id, OWNER, suggestion.id)
        const post = ownPost("501", "Typed errors made our retries boring and quite calm", 1)

        yield* publishing.posted(user.id, [post])
        const unsure = (yield* lifecycle.get(user.id, suggestion.id)).suggestion
        const rejected = yield* (yield* Posting).rejectPost(user.id, OWNER, suggestion.id, post.id)
        yield* publishing.posted(user.id, [post])
        const after = yield* lifecycle.get(user.id, suggestion.id)

        assert.deepStrictEqual(
          [unsure.status, unsure.match],
          ["kept", {
            by: "text",
            similarity: null,
            confidence: "unsure",
            candidates: [{ postId: post.id, similarity: 0.6 }]
          }]
        )
        assert.deepStrictEqual(
          [rejected.status, rejected.match, after.suggestion.match, after.events.at(-1)?.data],
          ["kept", null, null, { kind: "unposted", postId: post.id, to: null }]
        )
      }))
  })

  describe("analysed", () => {
    it.effect("analytics 25 hours after posting: h24 filled, one measured event for two captures", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const publishing = yield* Publishing
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        yield* ingest(user.id, [responseRecord("CreateTweet", { viewer: ME })])
        const text = "Typed errors made our retries boring in the best way possible"
        const post = ownPost("502", text, 1)
        yield* savePosts(user.id, [post])
        const { suggestion } = yield* lifecycle.create(user.id, OWNER, {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text }
        }, SAVE)
        yield* publishing.posted(user.id, [post])
        const point = (hours: number, impressions: number) => ({
          accountId: account.id,
          xPostId: post.id,
          capturedAt: DateTime.addDuration(post.createdAt, Duration.hours(hours)),
          metrics: { Impressions: impressions, Engagements: 12, Likes: 9, Follows: 1 }
        })

        yield* publishing.analysed(user.id, [point(23, 80)])
        yield* publishing.analysed(user.id, [point(25, 120)])
        yield* publishing.analysed(user.id, [point(26, 130)])
        const detail = yield* lifecycle.get(user.id, suggestion.id)

        assert.deepStrictEqual(detail.suggestion.outcome, {
          h24: {
            impressions: 120,
            engagements: 12,
            likes: 9,
            replies: 0,
            reposts: 0,
            quotes: 0,
            bookmarks: 0,
            profileVisits: 0,
            follows: 1
          },
          final: false,
          relative: null
        })
        assert.strictEqual(detail.events.filter((event) => event.data.kind === "measured").length, 1)
      }))
  })
})
