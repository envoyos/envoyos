import { assert, describe, it } from "@effect/vitest"
import {
  askedOf,
  MAX_BODY_CHARS,
  requestOf,
  responseOf,
  unknownOf,
  unknownResponseOf
} from "../../../src/capture/Requests.ts"

const PAGE = "https://x.com/home"
const HOME = "https://x.com/i/api/graphql/abc123/HomeTimeline?variables=%7B%22count%22%3A20%7D&features=%7B%7D"

describe("requestOf", () => {
  it("a GraphQL feed: its operation, X's query id, its path and the variables in its URL, never the features", () => {
    assert.deepStrictEqual(requestOf(HOME, PAGE), {
      operation: "HomeTimeline",
      graphql: true,
      variables: { count: 20 },
      queryId: "abc123",
      path: "/i/api/graphql/abc123/HomeTimeline"
    })
  })

  it("a REST write under /i/api: its path without /i/api", () => {
    assert.deepStrictEqual(requestOf("https://x.com/i/api/1.1/friendships/create.json", PAGE), {
      operation: "/1.1/friendships/create.json",
      graphql: false,
      variables: undefined,
      queryId: undefined,
      path: "/i/api/1.1/friendships/create.json"
    })
  })

  // Mobile x.com (Orion on iPhone) calls X's API hosts rather than `x.com/i/api`, with the same operation names.
  it.each([
    [
      "api.x.com GraphQL",
      "https://api.x.com/graphql/U0cdisy7QFIoTfu3-Okw0A/HomeTimeline?variables=%7B%22count%22%3A20%7D",
      { operation: "HomeTimeline", path: "/graphql/U0cdisy7QFIoTfu3-Okw0A/HomeTimeline" }
    ],
    [
      "api.x.com REST 1.1",
      "https://api.x.com/1.1/friendships/create.json",
      { operation: "/1.1/friendships/create.json", path: "/1.1/friendships/create.json" }
    ],
    [
      "api.twitter.com GraphQL",
      "https://api.twitter.com/graphql/nBS-WpgA6ZG0CyNHD517JQ/TweetDetail",
      { operation: "TweetDetail", path: "/graphql/nBS-WpgA6ZG0CyNHD517JQ/TweetDetail" }
    ],
    [
      "mobile.x.com under /i/api",
      "https://mobile.x.com/i/api/graphql/abc/SearchTimeline",
      { operation: "SearchTimeline", path: "/i/api/graphql/abc/SearchTimeline" }
    ]
  ])("%s: read like x.com", (_name, url, expected) => {
    const request = requestOf(url, "https://x.com/home")

    assert.deepStrictEqual({ operation: request?.operation, path: request?.path }, expected)
  })

  it("a relative URL: read against the page", () => {
    assert.strictEqual(requestOf("/i/api/graphql/abc/SearchTimeline", PAGE)?.operation, "SearchTimeline")
  })

  it.each([
    ["direct messages", "https://x.com/i/api/graphql/abc/DMInboxTimeline"],
    ["a token", "https://x.com/i/api/graphql/abc/grokAccountJwtQuery"],
    ["the REST inbox", "https://x.com/i/api/1.1/dm/inbox_initial_state.json"],
    ["account settings", "https://x.com/i/api/1.1/account/settings.json"]
  ])("never kept, %s: not read", (_name, url) => {
    assert.strictEqual(requestOf(url, PAGE), undefined)
  })

  it("an operation tide doesn't read: not read", () => {
    assert.strictEqual(requestOf("https://x.com/i/api/graphql/abc/ViewerBadgeCounts", PAGE), undefined)
  })

  it("not X's API: not read", () => {
    assert.strictEqual(requestOf("https://pbs.twimg.com/media/a.jpg", PAGE), undefined)
  })

  it("a URL that isn't one: not read", () => {
    assert.strictEqual(requestOf("http://[", PAGE), undefined)
  })
})

describe("askedOf", () => {
  const like = {
    operation: "FavoriteTweet",
    graphql: true,
    variables: undefined,
    queryId: "q",
    path: "/i/api/graphql/q/FavoriteTweet"
  }

  it("a GraphQL POST: its body's variables, not its features or query id", () => {
    const body = JSON.stringify({ variables: { tweet_id: "1" }, features: { a: true }, queryId: "q" })

    assert.deepStrictEqual(askedOf(like, body), { variables: { tweet_id: "1" } })
  })

  it("a GraphQL GET: the variables from its URL", () => {
    assert.deepStrictEqual(askedOf({ ...like, variables: { count: 20 } }, undefined), { variables: { count: 20 } })
  })

  it("a REST form body: its fields", () => {
    const follow = {
      operation: "/1.1/friendships/create.json",
      graphql: false,
      variables: undefined,
      queryId: undefined,
      path: "/i/api/1.1/friendships/create.json"
    }

    assert.deepStrictEqual(askedOf(follow, "user_id=42&include_profile_interstitial_type=1"), {
      requestBody: { user_id: "42", include_profile_interstitial_type: "1" }
    })
  })

  it("a REST JSON body: as sent", () => {
    const feedback = {
      operation: "/2/timeline/feedback.json",
      graphql: false,
      variables: undefined,
      queryId: undefined,
      path: "/i/api/2/timeline/feedback.json"
    }

    assert.deepStrictEqual(askedOf(feedback, `{"feedback_type":"NotInterested"}`), {
      requestBody: { feedback_type: "NotInterested" }
    })
  })

  it("no body and no variables: nothing", () => {
    assert.deepStrictEqual(askedOf({ ...like, graphql: false }, undefined), {})
  })
})

describe("responseOf", () => {
  const input = {
    request: {
      operation: "HomeTimeline",
      graphql: true,
      variables: { count: 20 },
      queryId: "abc123",
      path: "/i/api/graphql/abc123/HomeTimeline"
    },
    asked: { variables: { count: 20 } },
    method: "get",
    status: 200,
    contentType: "application/json; charset=utf-8",
    body: "{}",
    pageUrl: PAGE
  }

  it("a JSON response: the record, method upper-cased", () => {
    assert.deepStrictEqual(responseOf(input), {
      kind: "response",
      operation: "HomeTimeline",
      method: "GET",
      status: 200,
      variables: { count: 20 },
      body: "{}",
      pageUrl: PAGE,
      queryId: "abc123",
      path: "/i/api/graphql/abc123/HomeTimeline"
    })
  })

  it("not JSON: none", () => {
    assert.strictEqual(responseOf({ ...input, contentType: "text/html" }), undefined)
  })

  it("a body over the limit: the record without its body, and how long it was, rather than cut", () => {
    const record = responseOf({ ...input, body: "x".repeat(MAX_BODY_CHARS + 1) })

    assert.deepStrictEqual([record?.body, record?.bodyChars], ["", MAX_BODY_CHARS + 1])
  })
})

describe("unknownOf", () => {
  it("an operation tide doesn't read, on the home page: its name, query id, variables' names and the page's path", () => {
    const url =
      "https://x.com/i/api/graphql/q1/HomeFollowingTimeline?variables=%7B%22count%22%3A20%2C%22cursor%22%3A%22x%22%7D"

    assert.deepStrictEqual(unknownOf(url, "https://x.com/home?ref=1"), {
      operation: "HomeFollowingTimeline",
      queryId: "q1",
      variableKeys: ["count", "cursor"],
      pagePath: "/home"
    })
  })

  it("an operation tide reads: not reported", () => {
    assert.strictEqual(unknownOf(HOME, PAGE), undefined)
  })

  it("an operation tide must never keep: not even its name", () => {
    assert.strictEqual(unknownOf("https://x.com/i/api/graphql/abc/DMInboxTimeline", PAGE), undefined)
  })

  it("on a private page (messages): nothing reported, whatever the operation's name", () => {
    assert.strictEqual(
      unknownOf("https://x.com/i/api/graphql/abc/ConversationPreview", "https://x.com/messages/1-2"),
      undefined
    )
  })

  it("one of X's background requests already looked at (badge counts): not reported", () => {
    assert.strictEqual(unknownOf("https://x.com/i/api/graphql/q2/fetchNotificationBadgeCountsQuery", PAGE), undefined)
  })

  it("not X's API: not reported", () => {
    assert.strictEqual(unknownOf("https://pbs.twimg.com/media/a.jpg", PAGE), undefined)
  })
})

describe("unknownResponseOf", () => {
  const request = { operation: "ExploreTrends", pagePath: "/explore" }

  it("a declared length: its size, never the body", () => {
    assert.deepStrictEqual(unknownResponseOf({ request, method: "get", status: 200, contentLength: "1234" }), {
      kind: "unknown",
      operation: "ExploreTrends",
      pagePath: "/explore",
      method: "GET",
      status: 200,
      bytes: 1234
    })
  })

  it("no declared length: the size unknown", () => {
    assert.strictEqual(unknownResponseOf({ request, method: "GET", status: 200, contentLength: null }).bytes, null)
  })
})
