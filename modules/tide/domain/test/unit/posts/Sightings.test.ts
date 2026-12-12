import { assert, describe, it } from "@effect/vitest"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { mergeSightings } from "@envoyos/tide-domain/posts/Sightings"
import { plainPost } from "../../fixtures/Posts.ts"

const photo = {
  kind: "photo" as const,
  mediaKey: "3_1",
  url: "https://pbs.twimg.com/media/a.jpg",
  width: 1200,
  height: 800,
  altText: "a chart"
}

describe("mergeSightings", () => {
  it("a newer full sighting: the newer post as it is", () => {
    const older = plainPost()
    const newer = plainPost({ counts: { ...older.counts, likes: 5 } })

    assert.deepStrictEqual(mergeSightings(older, newer), newer)
  })

  it("a long post then a slim copy of its first part: the full text and its range stay, the counts are the copy's", () => {
    const long = plainPost({ text: "a long post, every word of it", displayRange: [0, 29], isLong: true })
    const slim = plainPost({ text: "a long post", displayRange: [0, 11], counts: { ...long.counts, likes: 9 } })

    const merged = mergeSightings(long, slim)

    assert.deepStrictEqual(
      [merged.text, merged.displayRange, merged.isLong, merged.counts.likes],
      ["a long post, every word of it", [0, 29], true, 9]
    )
  })

  it("a slim copy without media, conversation, card or quote: the older ones kept", () => {
    const full = plainPost({ media: [photo], conversationId: "9" as XPostId, quoteOf: "8" as XPostId })
    const slim = plainPost({ conversationId: null })

    const merged = mergeSightings(full, slim)

    assert.deepStrictEqual([merged.media, merged.conversationId, merged.quoteOf], [[photo], "9", "8"])
  })

  it("a copy of a photo without its size or alt text: the older size and alt text", () => {
    const full = plainPost({ media: [photo] })
    const slim = plainPost({ media: [{ ...photo, width: 0, height: 0, altText: null }] })

    assert.deepStrictEqual(mergeSightings(full, slim).media, [photo])
  })

  it("a sighting without views: the views known before", () => {
    const older = plainPost()
    const newer = plainPost({ counts: { ...older.counts, views: null, likes: 3 } })

    assert.deepStrictEqual(mergeSightings(older, newer).counts, { ...older.counts, likes: 3 })
  })

  it("an analytics page's sighting that didn't know quotes: the quotes known before", () => {
    const older = plainPost({ counts: { views: 10, likes: 1, replies: 0, reposts: 0, quotes: 4, bookmarks: 0 } })
    const analytics = plainPost({ counts: { views: 148, likes: 7, replies: 0, reposts: 1, quotes: 0, bookmarks: 0 } })

    assert.deepStrictEqual(mergeSightings(older, analytics, ["quotes"]).counts, {
      views: 148,
      likes: 7,
      replies: 0,
      reposts: 1,
      quotes: 4,
      bookmarks: 0
    })
  })

  it("an edited post's newer sighting with fewer edits listed: every edit kept", () => {
    const edits = ["1" as XPostId, "5" as XPostId]
    const older = plainPost({ editIds: edits })

    assert.deepStrictEqual(mergeSightings(older, plainPost()).editIds, edits)
  })

  it("a community note gone from a slim copy: the note kept", () => {
    const noted = plainPost({ communityNote: "Context: the chart is from 2020" })

    assert.strictEqual(mergeSightings(noted, plainPost()).communityNote, "Context: the chart is from 2020")
  })
})
