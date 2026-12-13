import { assert, describe, it } from "@effect/vitest"
import { installHook } from "../../../src/page/Hook.ts"
import { openRelay } from "../../utils/Relay.ts"
import { serveX, X_BODY } from "../../utils/XServer.ts"

const HOME =
  "https://x.com/i/api/graphql/abc/HomeTimeline?variables=%7B%22count%22%3A20%7D&features=%7B%22a%22%3Atrue%7D"

serveX(window)
installHook(window)
const relay = openRelay(window)

describe("installHook", () => {
  it("a feed X loads: captured with what it asked, and the page gets its response whole", async () => {
    const response = await fetch(HOME)

    const record = await relay.next("response")

    assert.strictEqual(await response.text(), X_BODY)
    assert.deepStrictEqual(record, {
      kind: "response",
      operation: "HomeTimeline",
      method: "GET",
      status: 200,
      variables: { count: 20 },
      body: X_BODY,
      pageUrl: location.href,
      queryId: "abc",
      path: "/i/api/graphql/abc/HomeTimeline"
    })
  })

  it("a feed mobile x.com loads from api.x.com: captured like the desktop's", async () => {
    await fetch("https://api.x.com/graphql/q5/HomeTimeline?variables=%7B%22count%22%3A20%7D")

    const record = await relay.next("response")

    assert.deepStrictEqual(
      [record.operation, record.queryId, record.path, record.body],
      ["HomeTimeline", "q5", "/graphql/q5/HomeTimeline", X_BODY]
    )
  })

  it("an operation tide doesn't read: reported by name and page, its body never read", async () => {
    const response = await fetch(
      "https://x.com/i/api/graphql/q9/HomeFollowingTimeline?variables=%7B%22count%22%3A20%7D"
    )

    const record = await relay.next("unknown")

    assert.strictEqual(await response.text(), X_BODY)
    assert.deepStrictEqual(record, {
      kind: "unknown",
      operation: "HomeFollowingTimeline",
      queryId: "q9",
      variableKeys: ["count"],
      pagePath: location.pathname,
      method: "GET",
      status: 200,
      bytes: null
    })
  })

  it("a like sent with POST: the variables it sent, never its features", async () => {
    await fetch("https://x.com/i/api/graphql/abc/FavoriteTweet", {
      method: "POST",
      body: JSON.stringify({ variables: { tweet_id: "2130205132935885028" }, features: { a: true }, queryId: "abc" })
    })

    const record = await relay.next("response")

    assert.deepStrictEqual(
      [record.operation, record.method, record.variables],
      ["FavoriteTweet", "POST", { tweet_id: "2130205132935885028" }]
    )
  })

  it("direct messages: never read, and the page still reads them", async () => {
    const messages = await fetch("https://x.com/i/api/graphql/abc/DMInboxTimeline")
    await fetch(HOME)

    const record = await relay.next("response")

    assert.strictEqual(record.operation, "HomeTimeline")
    assert.strictEqual(await messages.text(), X_BODY)
  })

  it("a page offering another channel later: ignored, records keep coming to the relay's", async () => {
    const other = new MessageChannel()
    window.postMessage({ "tide:channel": true }, location.origin, [other.port2])
    await fetch(HOME)

    const record = await relay.next("response")

    assert.strictEqual(record.operation, "HomeTimeline")
  })

  it("a link copied by X's \"Copy link\": the post it links to", async () => {
    await navigator.clipboard.writeText("https://x.com/sample123/status/2130205132935885028?s=20").catch(() =>
      undefined
    )

    const record = await relay.next("ui")

    assert.deepStrictEqual(
      [record.action, record.post, record.target],
      ["clipboard", { id: "2130205132935885028" }, { href: "https://x.com/sample123/status/2130205132935885028?s=20" }]
    )
  })

  it("a page opened in the app: where, and how", async () => {
    const before = location.href
    history.replaceState(history.state, "", `${location.pathname}?opened=1`)

    const record = await relay.next("nav")
    history.replaceState(history.state, "", before)

    assert.deepStrictEqual([new URL(record.url).search, record.how], ["?opened=1", "replaceState"])
  })
})
