import { assert, describe, it } from "@effect/vitest"
import { ALLOWED_OPERATIONS, captureRule, isBackground, isNeverKept, surfaceOf } from "@envoyos/tide-x/Operations"

describe("captureRule", () => {
  it.each(
    [
      ["HomeTimeline", "parsed"],
      ["followingQuery", "parsed"],
      ["followersQuery", "parsed"],
      ["verifiedFollowersQuery", "parsed"],
      ["payUserGateAccessQuery", "refused"],
      ["accountSwitchSlotUsersQuery", "refused"],
      ["p2", "dropped"],
      ["TweetDetail", "parsed"],
      ["UserByScreenName", "parsed"],
      ["contentPageQuery", "parsed"],
      ["HomeLatestTimelineQuery", "parsed"],
      ["SearchByRawQuery", "parsed"],
      ["BookmarkAdd", "kept"],
      ["PremiumHubQuery", "dropped"],
      ["/1.1/friendships/create.json", "kept"],
      ["ViewerBadgeCounts", "dropped"],
      ["/fleets/v1/avatar_content", "dropped"],
      ["DMInboxTimeline", "refused"],
      ["/i/api/1.1/dm/inbox_initial_state.json", "refused"],
      ["grokAccountJwtQuery", "refused"],
      ["DelegatedAccountListQuery", "refused"],
      ["useFetchProductSubscriptionsQuery", "refused"],
      ["/1.1/account/settings.json", "refused"]
    ] as const
  )("%s: %s", (operation, expected) => {
    assert.strictEqual(captureRule(operation), expected)
  })

  it("no operation tide reads is one it must never keep", () => {
    assert.deepStrictEqual(ALLOWED_OPERATIONS.filter(isNeverKept), [])
  })
})

describe("surfaceOf", () => {
  it.each(
    [
      ["HomeTimeline", "forYou"],
      ["HomeLatestTimeline", "following"],
      ["TweetDetail", "post"],
      ["UserOriginalsTimeline", "profile"],
      ["SearchTimeline", "search"],
      ["Bookmarks", "bookmarks"],
      ["HomeLatestTimelineQuery", "following"],
      ["genericTimelineQuery", "explore"],
      ["likesQuery", "profile"],
      ["ViewerBadgeCounts", "other"]
    ] as const
  )("%s: %s", (operation, expected) => {
    assert.strictEqual(surfaceOf(operation), expected)
  })
})

describe("isBackground", () => {
  it.each(
    [
      ["fetchNotificationBadgeCountsQuery", true],
      ["/1.1/live_video_stream/status/28_2123396897545113600", true],
      ["HomeLatestTimelineQuery", false],
      ["someNewQuery", false]
    ] as const
  )("%s: %s", (operation, expected) => {
    assert.strictEqual(isBackground(operation), expected)
  })
})
