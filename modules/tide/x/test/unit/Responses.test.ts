import { assert, describe, it } from "@effect/vitest"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { parseResponse } from "@envoyos/tide-x/Responses"
import { responseFixture } from "../utils/Fixtures.ts"

describe("parseResponse", () => {
  it.each(
    [
      ["HomeTimeline", { surface: "forYou", posts: 8, users: 8, entries: 5 }],
      ["HomeLatestTimeline", { surface: "following", posts: 5, users: 5, entries: 5 }],
      ["TweetDetail", { surface: "post", posts: 10, users: 6, entries: 10 }],
      ["SearchTimeline", { surface: "search", posts: 9, users: 7, entries: 6 }],
      ["Bookmarks", { surface: "bookmarks", posts: 1, users: 1, entries: 1 }],
      ["UserOriginalsTimeline", { surface: "profile", posts: 5, users: 4, entries: 5 }],
      ["UserRepliesTimeline", { surface: "profile", posts: 12, users: 5, entries: 12 }],
      ["UserRepostsTimeline", { surface: "profile", posts: 12, users: 5, entries: 6 }],
      ["UserByScreenName", { surface: "profile", posts: 0, users: 1, entries: 0 }],
      ["UsersByRestIds", { surface: "profile", posts: 0, users: 1, entries: 0 }],
      ["BlueVerifiedFollowers", { surface: "profile", posts: 0, users: 6, entries: 0 }],
      ["FollowersYouKnow", { surface: "profile", posts: 0, users: 6, entries: 0 }],
      ["SidebarUserRecommendations", { surface: "other", posts: 0, users: 3, entries: 0 }],
      ["NotificationsTimeline", { surface: "notifications", posts: 5, users: 7, entries: 1 }],
      ["ExplorePage", { surface: "explore", posts: 1, users: 1, entries: 0 }],
      ["CreateTweet", { surface: "other", posts: 0, users: 1, entries: 0 }]
    ] as const
  )("%s, a real response: every post, person and entry, nothing failed", (operation, expected) => {
    const parsed = parseResponse(operation, responseFixture(operation))

    assert.deepStrictEqual(
      {
        surface: parsed.surface,
        posts: parsed.posts.length,
        users: parsed.users.length,
        entries: parsed.entries.length,
        failures: parsed.failures
      },
      { ...expected, failures: [] }
    )
  })

  it.each(
    [
      ["HomeTimeline", { surface: "forYou", posts: 6, users: 6, entries: 5 }],
      ["TweetDetail", { surface: "post", posts: 10, users: 7, entries: 10 }],
      ["TweetResultByRestId", { surface: "post", posts: 1, users: 1, entries: 0 }],
      ["UserOriginalsTimeline", { surface: "profile", posts: 8, users: 5, entries: 6 }],
      ["UserByScreenName", { surface: "profile", posts: 0, users: 1, entries: 0 }],
      ["NotificationsTimeline", { surface: "notifications", posts: 2, users: 9, entries: 0 }],
      ["contentPageQuery", { surface: "other", posts: 31, users: 1, entries: 0 }]
    ] as const
  )("%s, a real response in X's current shape: every post, person and entry, nothing failed", (operation, expected) => {
    const parsed = parseResponse(operation, responseFixture(operation, 1, "current"))

    assert.deepStrictEqual(
      {
        surface: parsed.surface,
        posts: parsed.posts.length,
        users: parsed.users.length,
        entries: parsed.entries.length,
        failures: parsed.failures
      },
      { ...expected, failures: [] }
    )
  })

  it("a feed's entries in X's current shape, in order, the ad marked", () => {
    const parsed = parseResponse("HomeTimeline", responseFixture("HomeTimeline", 1, "current"))

    assert.deepStrictEqual(parsed.entries.map((entry) => [entry.position, entry.postId, entry.promoted]), [
      [1, "2131046287994724486", false],
      [2, "2130827629062230484", true],
      [3, "2131253592317390877", false],
      [4, "2130994846034976981", false],
      [5, "2131010341995778090", false]
    ])
  })

  it("the line X shows above a post, in X's current shape", () => {
    const body = {
      data: {
        instructions: [{
          __typename: "TimelineAddEntries",
          entries: [{
            entry_id: "tweet-1",
            content: {
              content: {
                tweet_results: { result: { rest_id: "2130205132935885028" } },
                social_context: { text: "Pinned" }
              }
            }
          }]
        }]
      }
    }

    assert.deepStrictEqual(parseResponse("UserOriginalsTimeline", body).entries, [
      { postId: "2130205132935885028" as XPostId, position: 1, promoted: false, socialContext: "Pinned" }
    ])
  })

  it("an analytics page's post in X's current shape: by the account signed in, its organic counts, quotes unknown", () => {
    const parsed = parseResponse("contentPageQuery", responseFixture("contentPageQuery", 1, "current"))
    const first = parsed.posts.find(({ post }) => post.id === "2131071963749867750")

    assert.deepStrictEqual(
      [first?.post.authorId, first?.post.counts, first?.unknownCounts, first?.state],
      [
        "1000000000000000001",
        { views: 148, likes: 7, replies: 0, reposts: 1, quotes: 0, bookmarks: 0 },
        ["quotes"],
        null
      ]
    )
  })

  it("a response holding a timeline with no entries: a timeline, nothing failed", () => {
    const parsed = parseResponse("HomeTimeline", {
      data: { home: { home_timeline_urt: { instructions: [{ type: "TimelineTerminateTimeline" }] } } }
    })

    assert.deepStrictEqual([parsed.timeline, parsed.posts, parsed.failures], [true, [], []])
  })

  it("a response with no timeline, post or person: not a timeline", () => {
    assert.isFalse(parseResponse("HomeTimeline", { data: { home: { renamed_timeline: {} } } }).timeline)
  })

  it("a post that is only a reference (an empty legacy): not read, not a failure", () => {
    const body = { data: { __typename: "Tweet", rest_id: "1", legacy: {} } }

    assert.deepStrictEqual(parseResponse("HomeTimeline", body).failures, [])
  })

  it("a feed's entries in the order X served them", () => {
    const parsed = parseResponse("HomeTimeline", responseFixture("HomeTimeline"))

    assert.deepStrictEqual(parsed.entries.map((entry) => [entry.position, entry.postId]), [
      [1, "2130386565927223370"],
      [2, "2130039728321732963"],
      [3, "2130550184476344548"],
      [4, "2130431155363107112"],
      [5, "2130205132935885028"]
    ])
  })

  it("an ad and the line X shows above a post", () => {
    const body = {
      data: {
        instructions: [{
          type: "TimelineAddEntries",
          entries: [{
            entryId: "promoted-tweet-1",
            content: {
              itemContent: {
                tweet_results: { result: { rest_id: "2130205132935885028" } },
                promotedMetadata: {},
                socialContext: { text: "Liked by someone" }
              }
            }
          }]
        }]
      }
    }

    assert.deepStrictEqual(parseResponse("HomeTimeline", body).entries, [
      { postId: "2130205132935885028" as XPostId, position: 1, promoted: true, socialContext: "Liked by someone" }
    ])
  })

  it("a post that no longer fits: a failure with its path, and the rest still read", () => {
    const body = {
      data: [
        {
          __typename: "Tweet",
          rest_id: "1",
          legacy: { full_text: "no counts", created_at: "Wed Dec 09 10:00:00 +0000 2026" }
        },
        responseFixture("UserByScreenName")
      ]
    }

    const parsed = parseResponse("UserByScreenName", body)

    assert.deepStrictEqual(
      { users: parsed.users.length, paths: parsed.failures.map((failure) => failure.path) },
      { users: 1, paths: ["data[0]"] }
    )
  })
})
