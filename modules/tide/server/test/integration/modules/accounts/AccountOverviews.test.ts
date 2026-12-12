import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { AccountOverviews } from "../../../../src/modules/accounts/AccountOverviews.ts"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord, xResponse } from "../../../fixtures/Captures.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { ingest } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = { id: "1257435621771141120", handle: "envoy1084" }
const now = Date.now()
const day = 86_400_000

const notifications = (followers: number, capturedAt: number) => ({
  ...responseRecord("NotificationsTimeline", { viewer: ME, capturedAt }),
  body: xResponse("NotificationsTimeline").replace("\"followers\": 505", `"followers": ${followers}`)
})

// Real time: `list` reads the clock for "a week ago", and the test clock (at the epoch) cannot be moved to this year
// without running every scheduled job on the way.
layer(TestFeatures, { excludeTestServices: true })("AccountOverviews", (it) => {
  describe("list", () => {
    it.effect("a captured account: its profile as captured", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        yield* ingest(user.id, [responseRecord("NotificationsTimeline", { viewer: ME })])

        const [overview] = yield* (yield* AccountOverviews).list(user.id)

        assert.deepStrictEqual(overview?.profile, {
          name: "Vedant | envoy1084 💙",
          avatarUrl: "https://pbs.twimg.com/profile_images/1993046174329454604/bK5VFuXs_normal.jpg",
          verified: true
        })
      }))

    it.effect("an account nothing was captured for: no profile, no history", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(ME.handle))

        const [overview] = yield* (yield* AccountOverviews).list(user.id)

        assert.deepStrictEqual([overview?.profile, overview?.followerHistory], [null, []])
      }))

    it.effect("two snapshots within the week: both, oldest first", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        yield* ingest(user.id, [notifications(505, now - 2 * day)])
        yield* ingest(user.id, [notifications(520, now - day)])

        const [overview] = yield* (yield* AccountOverviews).list(user.id)

        assert.deepStrictEqual(
          overview?.followerHistory.map((count) => [count.at.epochMilliseconds, count.followers]),
          [[now - 2 * day, 505], [now - day, 520]]
        )
      }))

    it.effect("a snapshot older than the week: the first point, before the week's own", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        yield* ingest(user.id, [notifications(500, now - 9 * day)])
        yield* ingest(user.id, [notifications(505, now - 5 * day)])
        yield* ingest(user.id, [notifications(520, now - day)])

        const [overview] = yield* (yield* AccountOverviews).list(user.id)

        assert.deepStrictEqual(
          overview?.followerHistory.map((count) => [count.at.epochMilliseconds, count.followers]),
          [[now - 9 * day, 500], [now - 5 * day, 505], [now - day, 520]]
        )
      }))

    it.effect("another user's account with the same handle: no profile, no history", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const { user: other } = yield* ownerFixture
        yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
        yield* (yield* Accounts).create(other.id, accountInput(ME.handle))
        yield* ingest(user.id, [notifications(505, now - day)])

        const [overview] = yield* (yield* AccountOverviews).list(other.id)

        assert.deepStrictEqual([overview?.profile, overview?.followerHistory], [null, []])
      }))
  })
})
