import { assert, describe, it } from "@effect/vitest"
import type { XUserId } from "@envoyos/tide-domain/Ids"

import { postTextParts } from "../../../../src/tide/post/post-text.ts"

const NONE = { urls: [], mentions: [], hashtags: [], cashtags: [] }

describe("postTextParts", () => {
  it("plain text is one run", () => {
    assert.deepStrictEqual(postTextParts("ship it", NONE, [0, 7]), [{ text: "ship it", href: null }])
  })

  it("a link reads as X shows it and goes to the expanded URL", () => {
    const entities = {
      ...NONE,
      urls: [{
        url: "https://t.co/a",
        expandedUrl: "https://effect.website/docs",
        displayUrl: "effect.website/docs",
        indices: [5, 19] as const
      }]
    }
    assert.deepStrictEqual(postTextParts("Read https://t.co/a now", entities, [0, 23]), [
      { text: "Read ", href: null },
      { text: "effect.website/docs", href: "https://effect.website/docs" },
      { text: " now", href: null }
    ])
  })

  it("mentions, hashtags and cashtags keep their text and link to X", () => {
    const entities = {
      urls: [],
      mentions: [{ handle: "mira_builds", xUserId: null as XUserId | null, indices: [0, 12] as const }],
      hashtags: [{ text: "effect", indices: [13, 20] as const }],
      cashtags: [{ text: "ETH", indices: [21, 25] as const }]
    }
    assert.deepStrictEqual(postTextParts("@Mira_Builds #effect $ETH", entities, [0, 25]), [
      { text: "@Mira_Builds", href: "https://x.com/mira_builds", mention: "mira_builds" },
      { text: " ", href: null },
      { text: "#effect", href: "https://x.com/hashtag/effect" },
      { text: " ", href: null },
      { text: "$ETH", href: "https://x.com/search?q=%24ETH" }
    ])
  })

  it("a reply's leading mention outside the shown range is left out", () => {
    const entities = { ...NONE, mentions: [{ handle: "theo_ts", xUserId: null, indices: [0, 8] as const }] }
    assert.deepStrictEqual(postTextParts("@theo_ts agreed", entities, [9, 15]), [{ text: "agreed", href: null }])
  })

  it("indices count code points, so an emoji before a link shifts nothing", () => {
    const entities = { ...NONE, hashtags: [{ text: "ship", indices: [2, 7] as const }] }
    assert.deepStrictEqual(postTextParts("🚀 #ship", entities, [0, 7]), [
      { text: "🚀 ", href: null },
      { text: "#ship", href: "https://x.com/hashtag/ship" }
    ])
  })

  it("X's escaped characters read as themselves", () => {
    assert.deepStrictEqual(postTextParts("a &lt; b &amp;&amp; c &gt; d", NONE, [0, 29]), [
      { text: "a < b && c > d", href: null }
    ])
  })

  it("an entity overlapping an earlier one is skipped", () => {
    const entities = {
      ...NONE,
      hashtags: [{ text: "abc", indices: [0, 4] as const }, { text: "bc", indices: [2, 4] as const }]
    }
    assert.deepStrictEqual(postTextParts("#abc", entities, [0, 4]), [{
      text: "#abc",
      href: "https://x.com/hashtag/abc"
    }])
  })
})
