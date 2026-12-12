import { assert, describe, it } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { contentsOf } from "../../../src/background/Contents.ts"
import type { CaptureRecord } from "../../../src/background/Queue.ts"
import { fixtureResponse } from "../../fixtures/Responses.ts"

const NO_IDS = { posts: [], people: [], articles: [], media: [], notifications: [], searches: [] }
const signedIn = { capturedAt: Date.UTC(2026, 11, 9, 10), viewerId: "42" as XUserId }

describe("contentsOf", () => {
  it("a search page: its posts, people, articles, media and query, each once", () => {
    const { counts, ids } = contentsOf(fixtureResponse("SearchTimeline"))

    assert.deepStrictEqual(
      {
        posts: ids.posts.length,
        people: ids.people.length,
        articles: ids.articles.length,
        media: ids.media.length,
        searches: ids.searches,
        counts
      },
      {
        posts: 9,
        people: 7,
        articles: 2,
        media: 4,
        searches: ["design guide"],
        counts: { records: 1, seen: 0, timelines: 0, analytics: 0, failures: 0, unknown: 0 }
      }
    )
  })

  it("a home feed page: a timeline", () => {
    assert.deepStrictEqual(contentsOf(fixtureResponse("HomeTimeline")).counts, {
      records: 1,
      seen: 0,
      timelines: 1,
      analytics: 0,
      failures: 0,
      unknown: 0
    })
  })

  it("an analytics page: analytics", () => {
    assert.deepStrictEqual(contentsOf(fixtureResponse("contentPageQuery")).counts, {
      records: 1,
      seen: 0,
      timelines: 0,
      analytics: 1,
      failures: 0,
      unknown: 0
    })
  })

  it("a failed response: the record alone", () => {
    const failed = { ...fixtureResponse("SearchTimeline"), status: 429 } as CaptureRecord

    assert.deepStrictEqual(contentsOf(failed), {
      ids: NO_IDS,
      counts: { records: 1, seen: 0, timelines: 0, analytics: 0, failures: 0, unknown: 0 },
      viewer: null
    })
  })

  it("posts on screen: seen, one each", () => {
    const seen = {
      kind: "seen",
      posts: [{ postId: "1" as XPostId, dwellMs: 900, at: 1 }, { postId: "2" as XPostId, dwellMs: 600, at: 2 }],
      ...signedIn
    } as CaptureRecord

    assert.deepStrictEqual(contentsOf(seen), {
      ids: NO_IDS,
      counts: { records: 1, seen: 2, timelines: 0, analytics: 0, failures: 0, unknown: 0 },
      viewer: null
    })
  })

  it("a page opened: the record alone", () => {
    const nav = { kind: "nav", url: "https://x.com/home", how: "load", ...signedIn } as CaptureRecord

    assert.deepStrictEqual(contentsOf(nav), {
      ids: NO_IDS,
      counts: { records: 1, seen: 0, timelines: 0, analytics: 0, failures: 0, unknown: 0 },
      viewer: null
    })
  })
})
