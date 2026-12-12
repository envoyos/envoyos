import { assert, describe, it } from "@effect/vitest"
import { actionFailureOf, actionOf } from "@envoyos/tide-x/Actions"
import { responseRecordFixture } from "../utils/Fixtures.ts"

const fromFixture = (operation: string) => actionOf({ operation, ...responseRecordFixture(operation) })

describe("actionOf", () => {
  it("a reply: its text, the post replied to, and the post it made", () => {
    const action = fromFixture("CreateTweet")

    assert.deepStrictEqual(
      { kind: action?.kind, postId: action?.postId, text: action?.text, made: action?.created?.post.replyTo?.postId },
      { kind: "reply", postId: "2130361566247735634", text: "doing this now", made: "2130361566247735634" }
    )
  })

  it("a post, and a quote by its link", () => {
    const post = actionOf({ operation: "CreateTweet", variables: { tweet_text: "gm" }, body: {} })
    const quote = actionOf({
      operation: "CreateTweet",
      variables: { tweet_text: "this", attachment_url: "https://x.com/someone/status/2130361566247735634" },
      body: {}
    })

    assert.deepStrictEqual([post?.kind, post?.postId, post?.created], ["post", null, null])
    assert.deepStrictEqual([quote?.kind, quote?.postId], ["quote", "2130361566247735634"])
  })

  it.each(
    [
      ["FavoriteTweet", "like", "2129997003614527921"],
      ["CreateBookmark", "bookmark", "2130361566247735634"],
      ["CreateShareLink", "share", "2130361566247735634"]
    ] as const
  )("%s, from the request: %s of its post", (operation, kind, postId) => {
    const action = fromFixture(operation)

    assert.deepStrictEqual([action?.kind, action?.postId], [kind, postId])
  })

  it.each(
    [
      ["FavoriteTweet", { tweetId: "1" }, "like", "1"],
      ["UnfavoriteTweet", { tweet_id: "1" }, "unlike", "1"],
      ["CreateRetweet", { tweet_id: "1" }, "repost", "1"],
      ["DeleteRetweet", { source_tweet_id: "1" }, "unrepost", "1"],
      ["DeleteBookmark", { tweet_id: "1" }, "unbookmark", "1"],
      ["DeleteTweet", { tweet_id: "1" }, "deletePost", "1"]
    ] as const
  )("%s: %s", (operation, variables, kind, postId) => {
    const action = actionOf({ operation, variables, body: {} })

    assert.deepStrictEqual([action?.kind, action?.postId], [kind, postId])
  })

  it("a follow and an unfollow: the person as X answered with them", () => {
    const follow = fromFixture("/1.1/friendships/create.json")
    const unfollow = fromFixture("/1.1/friendships/destroy.json")

    assert.deepStrictEqual(
      [follow?.kind, follow?.personId, follow?.person?.user.handle, unfollow?.kind],
      ["follow", "1518667546370756609", "mhenrixon", "unfollow"]
    )
  })

  it("an unfollow: no longer following, though X's answer still says so", () => {
    const unfollow = fromFixture("/1.1/friendships/destroy.json")

    assert.deepStrictEqual(unfollow?.person?.relationship, { following: false, followedBy: false })
  })

  it("a follow: following", () => {
    const follow = fromFixture("/1.1/friendships/create.json")

    assert.deepStrictEqual(follow?.person?.relationship, { following: true, followedBy: false })
  })

  it("the feedback request isn't an action: its menu click names the post", () => {
    assert.strictEqual(fromFixture("/2/timeline/feedback.json"), undefined)
  })

  it("a response that isn't an action: nothing", () => {
    assert.strictEqual(fromFixture("HomeTimeline"), undefined)
  })
})

describe("actionOf, X's newer request names", () => {
  it("a like in X's current shape: its post from tweetId", () => {
    const action = actionOf({ operation: "FavoriteTweet", ...responseRecordFixture("FavoriteTweet", 1, "current") })

    assert.deepStrictEqual([action?.kind, action?.postId], ["like", "2131069131655200812"])
  })

  it("a reply asked with camel-cased variables: its text and the post replied to", () => {
    const action = actionOf({
      operation: "CreateTweet",
      variables: { tweetText: "doing this now", reply: { inReplyToTweetId: "2130361566247735634" } },
      body: {}
    })

    assert.deepStrictEqual(
      [action?.kind, action?.postId, action?.text],
      ["reply", "2130361566247735634", "doing this now"]
    )
  })

  it("an unrepost asked with sourceTweetId: its post", () => {
    const action = actionOf({ operation: "DeleteRetweet", variables: { sourceTweetId: "7" }, body: {} })

    assert.deepStrictEqual([action?.kind, action?.postId], ["unrepost", "7"])
  })
})

describe("actionFailureOf", () => {
  it("a like that reads: no failure", () => {
    assert.isUndefined(actionFailureOf({ operation: "FavoriteTweet", variables: { tweetId: "1" }, body: {} }))
  })

  it("a like whose request names its post in a way tide doesn't know: a failure naming the variables", () => {
    assert.deepStrictEqual(
      actionFailureOf({ operation: "FavoriteTweet", variables: { postRestId: "1", source: "home" }, body: {} }),
      { path: "variables", message: "no post id in the request (its variables: postRestId, source)" }
    )
  })

  it("a post made with no text tide can read: a failure", () => {
    assert.deepStrictEqual(actionFailureOf({ operation: "CreateTweet", variables: { status: "gm" }, body: {} }), {
      path: "variables",
      message: "no text in the request (its variables: status)"
    })
  })

  it("a post made, X's answer holding a post that no longer fits: a failure at the answer's post", () => {
    const failure = actionFailureOf({
      operation: "CreateTweet",
      variables: { tweet_text: "gm" },
      body: { data: { create_tweet: { tweet_results: { result: { __typename: "Tweet", rest_id: "1" } } } } }
    })

    assert.strictEqual(failure?.path, "data.create_tweet.tweet_results.result")
  })

  it("X refusing the post (errors, no data): no failure of tide's", () => {
    assert.isUndefined(
      actionFailureOf({ operation: "CreateTweet", variables: { tweet_text: "gm" }, body: { errors: [{ code: 187 }] } })
    )
  })

  it("not an action: no failure", () => {
    assert.isUndefined(actionFailureOf({ operation: "HomeTimeline", body: {} }))
  })
})
