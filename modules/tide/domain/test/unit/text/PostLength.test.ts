import { assert, describe, it } from "@effect/vitest"
import { postLength, postLimit } from "@envoyos/tide-domain/text/PostLength"

describe("postLength", () => {
  it.each(
    [
      ["empty", "", 0],
      ["plain words", "Ship it today", 13],
      ["an emoji counts once", "Done 🚀", 6],
      ["a short link counts as 23", "See https://x.co", 27],
      ["a long link counts as 23", "See https://example.com/a/very/long/path/to/somewhere/far/away", 27],
      ["two links", "https://a.co and https://b.co", 51]
    ] as const
  )("%s", (_, text, expected) => {
    assert.strictEqual(postLength(text), expected)
  })
})

describe("postLimit", () => {
  it("without Premium: 280", () => {
    assert.strictEqual(postLimit(false), 280)
  })

  it("with Premium: 25,000", () => {
    assert.strictEqual(postLimit(true), 25_000)
  })
})
