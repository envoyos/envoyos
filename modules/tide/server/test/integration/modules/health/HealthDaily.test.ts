import { assert, describe, layer } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { dayOf } from "@envoyos/tide-domain/plan/Plan"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { HealthDaily } from "../../../../src/modules/health/HealthDaily.ts"
import { HealthExplain } from "../../../../src/modules/health/HealthExplain.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord } from "../../../fixtures/Captures.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { ingest, savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = { id: "1100000000000000001", handle: "viewer_one" }
const DAY = 86_400_000
const ZONE = "Asia/Kolkata"

layer(TestFeatures)("HealthDaily", (it) => {
  // A linked user in Kolkata whose account a capture verified a day ago, with a month of posts: 4,000 views each for
  // three weeks, then 400 each for the last week, two a day.
  const month = Effect.gen(function*() {
    const { thread, user } = yield* linkedUser
    yield* (yield* UserSettings).update(user.id, { timeZone: ZONE })
    const account = yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
    yield* ingest(user.id, [responseRecord("UserByScreenName", { viewer: ME, capturedAt: 0 })])
    yield* TestClock.adjust("1 day")
    const now = (yield* DateTime.now).epochMilliseconds
    const yesterday = dayOf(now - DAY, ZONE)
    const end = Date.parse(`${dayOf(now, ZONE)}T00:00:00+05:30`)
    yield* savePosts(
      user.id,
      Array.from({ length: 56 }, (_, n) => {
        const at = end - (Math.floor(n / 2) + 0.5) * DAY + (n % 2) * 3_600_000
        return plainPost({
          id: `${now}${String(n).padStart(2, "0")}` as XPostId,
          authorId: ME.id as XUserId,
          conversationId: `${now}${String(n).padStart(2, "0")}` as XPostId,
          createdAt: DateTime.makeUnsafe(at),
          counts: { views: n < 14 ? 400 : 4000, likes: 1, replies: 0, reposts: 0, quotes: 0, bookmarks: 0 }
        })
      })
    )
    return { user, thread, account, yesterday }
  })

  describe("compute", () => {
    it.effect("writes a day from a seeded month: reach down to a tenth of the month's, reachDrop raised", () =>
      Effect.gen(function*() {
        const { account, user, yesterday } = yield* month

        const { day, newFlags } = yield* (yield* HealthDaily).compute(user.id, account.id, yesterday)

        assert.deepStrictEqual(
          {
            reach: [day.reachMedian7d, day.reachMedian28d],
            posts7d: day.posts7d,
            postsToday: day.postsToday,
            flags: day.flags,
            newFlags
          },
          {
            reach: [400, 4000],
            posts7d: 14,
            postsToday: 2,
            flags: [{ code: "reachDrop", value: 0.1, threshold: 0.6 }],
            newFlags: ["reachDrop"]
          }
        )
      }))
  })

  describe("sweep", () => {
    it.effect("explains a new flag once with Sonnet and sends it once", () =>
      Effect.gen(function*() {
        const { account, thread, yesterday } = yield* month
        yield* (yield* RecordedModel).answer({
          job: "healthExplain",
          subject: `${account.id}:${yesterday}`,
          value: { explanation: "The last week's posts were links; the month before, stories." }
        })
        const health = yield* HealthExplain

        yield* health.sweep
        yield* health.sweep
        const messages = yield* (yield* ChatTest.ChatTest).messages(thread)

        assert.deepStrictEqual(messages.map((message) => message.text), [
          "**Reach on @viewer\\_one is 10% of its usual, under 60%.**\n\n" +
          "The last week's posts were links; the month before, stories."
        ])
      }))
  })
})
