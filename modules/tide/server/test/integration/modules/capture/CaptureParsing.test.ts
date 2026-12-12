import { assert, describe, layer } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { and, eq } from "drizzle-orm"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { CaptureParsing } from "../../../../src/modules/capture/CaptureParsing.ts"
import { Captures } from "../../../../src/modules/capture/Captures.ts"
import { captureOperations, captures } from "../../../../src/modules/capture/tables.ts"
import { PostCards } from "../../../../src/modules/posts/PostCards.ts"
import { postMetrics } from "../../../../src/modules/posts/tables.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER, xResponse } from "../../../fixtures/Captures.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest, rowsOf, savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("CaptureParsing", (it) => {
  describe("parse", () => {
    it.effect("a home feed and a profile of the user's account: everything written, the account verified", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))

        const captureId = yield* ingest(user.id, [
          responseRecord("HomeTimeline", { viewer: { id: VIEWER.id, handle: VIEWER.handle } }),
          responseRecord("UserByScreenName")
        ])
        const [account] = yield* (yield* Accounts).list(user.id)
        const [capture] = yield* db.select().from(captures).where(eq(captures.id, captureId as `capture_${string}`))

        assert.deepStrictEqual(yield* rowsOf(user.id), {
          posts: 8,
          metrics: 8,
          people: 9,
          snapshots: 9,
          sightings: 5,
          states: 8,
          relationships: 9
        })
        assert.deepStrictEqual(
          {
            xUserId: account?.xUserId,
            verified: account?.verifiedAt !== null,
            status: capture?.status,
            attributed: capture?.attributed
          },
          { xUserId: VIEWER.id, verified: true, status: "parsed", attributed: true }
        )
      }))

    it.effect("parsing a capture again changes nothing", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        const captureId = yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const before = yield* rowsOf(user.id)

        yield* (yield* CaptureParsing).parse(user.id, captureId)

        assert.deepStrictEqual(yield* rowsOf(user.id), before)
      }))

    it.effect("counts seen again unchanged add no history; changed, a row", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture
        const home = xResponse("HomeTimeline")
        yield* ingest(user.id, [responseRecord("HomeTimeline", { capturedAt: Date.UTC(2026, 11, 9, 10) })])
        yield* ingest(user.id, [responseRecord("HomeTimeline", { capturedAt: Date.UTC(2026, 11, 9, 11) })])

        yield* ingest(user.id, [responseRecord("HomeTimeline", {
          body: home.replace(`"favorite_count": 33`, `"favorite_count": 34`),
          capturedAt: Date.UTC(2026, 11, 9, 12)
        })])
        const history = yield* db.select({ likes: postMetrics.likes }).from(postMetrics).where(and(
          eq(postMetrics.userId, user.id as `user_${string}`),
          eq(postMetrics.xPostId, "2130205132935885028")
        )).orderBy(postMetrics.capturedAt)

        assert.deepStrictEqual(history.map((row) => row.likes), [33, 34])
      }))

    it.effect("an X account the user hasn't added: added, verified, with the first colour, and the capture its own", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture

        const captureId = yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const accounts = yield* (yield* Accounts).list(user.id)
        const [capture] = yield* db.select().from(captures).where(eq(captures.id, captureId as `capture_${string}`))

        assert.deepStrictEqual(
          accounts.map((account) => ({
            handle: account.handle,
            xUserId: account.xUserId,
            colour: account.colour,
            verified: account.verifiedAt !== null
          })),
          [{ handle: VIEWER.handle, xUserId: VIEWER.id as XUserId, colour: "#6461e8", verified: true }]
        )
        assert.deepStrictEqual([capture?.attributed, capture?.accountIds], [true, [accounts[0]!.id]])
        assert.strictEqual((yield* rowsOf(user.id)).sightings, 5)
      }))

    it.effect("an X account added from a capture: the next colour after the user's own", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, { ...accountInput("envoy1084"), colour: "#6461e8" })

        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const accounts = yield* (yield* Accounts).list(user.id)

        assert.deepStrictEqual(accounts.map((account) => [account.handle, account.colour]), [
          ["envoy1084", "#6461e8"],
          [VIEWER.handle, "#e5484d"]
        ])
      }))

    it.effect("captures of an X account added from one: added once", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const captureId = yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        yield* (yield* CaptureParsing).parse(user.id, captureId)
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const accounts = yield* (yield* Accounts).list(user.id, { archived: true })

        assert.deepStrictEqual(accounts.map((account) => account.handle), [VIEWER.handle])
      }))

    it.effect("an X account the user archived: stays archived, the capture unattributed", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const [added] = yield* accounts.list(user.id)
        yield* accounts.archive(user.id, added!.id)

        const captureId = yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const all = yield* accounts.list(user.id, { archived: true })
        const [capture] = yield* db.select().from(captures).where(eq(captures.id, captureId as `capture_${string}`))

        assert.deepStrictEqual(all.map((account) => [account.id, account.archivedAt !== null]), [[added!.id, true]])
        assert.strictEqual(capture?.attributed, false)
      }))

    it.effect("at the limit of active accounts (10): nothing added, posts and people only, the capture unattributed", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* Effect.forEach(
          Array.from({ length: 10 }, (_, index) => `account${index}`),
          (handle) => accounts.create(user.id, accountInput(handle))
        )

        const captureId = yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const handles = (yield* accounts.list(user.id)).map((account) => account.handle)
        const [capture] = yield* db.select().from(captures).where(eq(captures.id, captureId as `capture_${string}`))
        const rows = yield* rowsOf(user.id)

        assert.deepStrictEqual(
          [handles.includes(VIEWER.handle), handles.length, rows.posts, rows.sightings, capture?.attributed],
          [false, 10, 8, 0, false]
        )
      }))

    it.effect("an X account at the limit, added by hand later: its captures attributed then", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        const full = yield* Effect.forEach(
          Array.from({ length: 10 }, (_, index) => `account${index}`),
          (handle) => accounts.create(user.id, accountInput(handle))
        )
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])

        yield* accounts.archive(user.id, full[0]!.id)
        yield* accounts.create(user.id, accountInput(VIEWER.handle))
        yield* (yield* Captures).attributePending(user.id)

        assert.strictEqual((yield* rowsOf(user.id)).sightings, 5)
      }))

    it.effect("two users capture as the same X account: each gets their own account", () =>
      Effect.gen(function*() {
        const first = yield* ownerFixture
        const second = yield* ownerFixture

        yield* ingest(first.user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        yield* ingest(second.user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        const [a] = yield* (yield* Accounts).list(first.user.id)
        const [b] = yield* (yield* Accounts).list(second.user.id)

        assert.deepStrictEqual(
          [a?.userId, b?.userId, a?.id === b?.id, a?.xUserId, b?.xUserId],
          [first.user.id, second.user.id, false, VIEWER.id, VIEWER.id]
        )
      }))

    it.effect("signed out: posts and people, nothing about an account", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: null })])
        const rows = yield* rowsOf(user.id)

        assert.deepStrictEqual([rows.posts, rows.sightings, rows.relationships], [8, 0, 0])
      }))

    it.effect("two users capture the same posts: each has their own copy", () =>
      Effect.gen(function*() {
        const first = yield* ownerFixture
        const second = yield* ownerFixture
        for (const { user } of [first, second]) {
          yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
          yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: VIEWER })])
        }

        const [a, b] = [yield* rowsOf(first.user.id), yield* rowsOf(second.user.id)]

        assert.deepStrictEqual([a.posts, a.sightings, b.posts, b.sightings], [8, 5, 8, 5])
      }))

    it.effect("a response that isn't JSON: counted as its operation's failure, the rest still parsed", () =>
      Effect.gen(function*() {
        const db = yield* Database
        const { user } = yield* ownerFixture

        const captureId = yield* ingest(user.id, [
          responseRecord("HomeTimeline"),
          responseRecord("TweetDetail", { body: "not json" })
        ])
        const operations = yield* db.select().from(captureOperations).where(
          eq(captureOperations.captureId, captureId as `capture_${string}`)
        ).orderBy(captureOperations.operation)

        assert.deepStrictEqual(
          operations.map((row) => [row.operation, row.responses, row.failures, row.firstFailure]),
          [["HomeTimeline", 1, 0, null], ["TweetDetail", 1, 1, "the body isn't JSON (cut short, or not X's API)"]]
        )
        assert.strictEqual((yield* rowsOf(user.id)).posts, 8)
      }))

    it.effect("a post deleted on X: shown nowhere, the open suggestion answering it withdrawn, the post kept", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("UserByScreenName", { viewer: VIEWER })])
        const own = plainPost({ id: "901" as XPostId, authorId: VIEWER.id as XUserId })
        yield* savePosts(user.id, [own])
        const { suggestion } = yield* (yield* Suggestions).create(
          user.id,
          { kind: "owner" },
          {
            account: account.id,
            kind: "quote",
            draft: { kind: "quote", text: "Still true a year on." },
            targetPostId: own.id
          },
          { dryRun: false }
        )

        yield* ingest(user.id, [
          responseRecord("DeleteTweet", { body: "{}", variables: { tweet_id: own.id }, viewer: VIEWER })
        ])
        const after = yield* (yield* Suggestions).get(user.id, suggestion.id)

        assert.deepStrictEqual(
          {
            cards: [...(yield* (yield* PostCards).cards(user.id, [own.id])).keys()],
            kept: (yield* rowsOf(user.id)).posts,
            status: after.suggestion.status,
            event: after.events.at(-1)?.data
          },
          {
            cards: [],
            kept: 1,
            status: "withdrawn",
            event: { kind: "withdrawn", why: "The post it answers was deleted on X." }
          }
        )
      }))
  })
})
