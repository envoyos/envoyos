import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Mentions } from "../../../../src/modules/mentions/Mentions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, VIEWER } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// In the `TweetDetail` fixture, two people reply to @austingriffith's thread; he answers the first.
const AUSTIN = { id: "2024211", handle: "austingriffith" }
const ANSWERED = "2130496177485603226"
const WAITING = "2130535344361865600"

layer(TestFeatures)("Mentions", (it) => {
  describe("mentions", () => {
    it.effect("two replies to the account, one answered: both, newest first, with their state", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const page = yield* (yield* Mentions).mentions(user.id, { account: account.id })

        assert.deepStrictEqual(
          page.items.map((mention) => [mention.card.post.id, mention.kind, mention.answered]),
          [[WAITING, "replied", false], [ANSWERED, "replied", true]]
        )
      }))

    it.effect("only those unanswered: the one waiting", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(AUSTIN.handle))
        yield* ingest(user.id, [responseRecord("TweetDetail", { viewer: AUSTIN })])

        const page = yield* (yield* Mentions).mentions(user.id, { account: account.id, unanswered: true })

        assert.deepStrictEqual(page.items.map((mention) => mention.card.post.id), [WAITING])
      }))

    it.effect("a repost of the account's post (\"RT @binji_x: …\"): not a mention, nobody waiting", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const binji = { id: "903437147134455810", handle: "binji_x" }
        const account = yield* (yield* Accounts).create(user.id, accountInput(binji.handle))
        yield* ingest(user.id, [responseRecord("HomeTimeline", { viewer: binji })])

        const page = yield* (yield* Mentions).mentions(user.id, { account: account.id })

        assert.deepStrictEqual(page.items.filter((mention) => mention.card.post.repostOf !== null), [])
      }))

    it.effect("an account tide hasn't learned the X id of: nothing yet", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("nobody_yet"))
        yield* ingest(user.id, [responseRecord("TweetDetail")])

        const page = yield* (yield* Mentions).mentions(user.id, { account: account.id })

        assert.deepStrictEqual(page, { items: [], nextPageToken: null })
      }))
  })

  describe("notifications", () => {
    it.effect("X's notifications: each with the people it names, the latest first", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput(VIEWER.handle))
        yield* ingest(user.id, [responseRecord("NotificationsTimeline", { viewer: VIEWER })])

        const page = yield* (yield* Mentions).notifications(user.id, { account: account.id })

        assert.strictEqual(page.items.length, 4)
        assert.isTrue(
          page.items.every((item, index) =>
            index === 0 || item.at.epochMilliseconds <= page.items[index - 1]!.at.epochMilliseconds
          )
        )
        assert.deepStrictEqual(
          page.items.find((item) => item.kind === "like")?.actors.map((person) => person.id).sort(),
          ["1561924896766443520", "1720696217817284608"]
        )
      }))
  })
})
