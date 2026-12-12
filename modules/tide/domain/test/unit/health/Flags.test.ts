import { assert, describe, it } from "@effect/vitest"
import { flagsOf, newFlags } from "@envoyos/tide-domain/health/Flags"

const DAY = 86_400_000
const NOW = 100 * DAY
// A healthy day: nothing raises a flag.
const CALM = {
  reachMedian7d: 1000,
  reachMedian28d: 1000,
  engagementRate7d: 0.02,
  followersDelta7d: 10,
  posts7d: 10,
  replies7d: 20,
  unfollows7d: 3,
  unfollowsWeeklyAvg28d: 2,
  postsLast3d: 4,
  postsToday: 2,
  lastCaptureAt: NOW - DAY
}
const CADENCE = { posts: 2, replies: 5, threads: 0, long: 0 }

describe("flagsOf", () => {
  it.each(
    [
      ["raises reachDrop at 59% of the month", { reachMedian7d: 590 }, CADENCE, ["reachDrop"]],
      ["does not raise reachDrop at 60%", { reachMedian7d: 600 }, CADENCE, []],
      ["does not raise reachDrop on 4 posts", { reachMedian7d: 100, posts7d: 4, replies7d: 8 }, CADENCE, []],
      ["raises noPosts after 3 days without a post", { postsLast3d: 0 }, CADENCE, ["noPosts"]],
      ["does not raise noPosts with one post in 3 days", { postsLast3d: 1 }, CADENCE, []],
      ["raises postingBurst past 3 times the cadence", { postsToday: 7 }, CADENCE, ["postingBurst"]],
      ["does not raise postingBurst at 3 times", { postsToday: 6 }, CADENCE, []],
      ["raises unfollowSpike past 3 times the weekly average", { unfollows7d: 7 }, CADENCE, ["unfollowSpike"]],
      ["does not raise unfollowSpike at 3 times", { unfollows7d: 6 }, CADENCE, []],
      ["raises replyRatioLow under a reply a post", { replies7d: 9 }, CADENCE, ["replyRatioLow"]],
      ["does not raise replyRatioLow at a reply a post", { replies7d: 10 }, CADENCE, []],
      ["raises no cadence flags without a cadence", { postsLast3d: 0, postsToday: 9, replies7d: 0 }, null, []],
      [
        "raises only captureStale when captures are 3 days old",
        { lastCaptureAt: NOW - 3 * DAY, reachMedian7d: 1, postsLast3d: 0 },
        CADENCE,
        ["captureStale"]
      ]
    ] as const
  )("%s", (_name, change, cadence, expected) => {
    assert.deepStrictEqual(flagsOf({ ...CALM, ...change }, cadence, NOW).map((flag) => flag.code), [...expected])
  })
})

describe("newFlags", () => {
  it("is a flag present today and not yesterday", () => {
    const today = [
      { code: "reachDrop", value: 0.5, threshold: 0.6 },
      { code: "noPosts", value: 3, threshold: 3 }
    ] as const

    assert.deepStrictEqual(newFlags(today, [{ code: "noPosts", value: 3, threshold: 3 }]), ["reachDrop"])
  })
})
