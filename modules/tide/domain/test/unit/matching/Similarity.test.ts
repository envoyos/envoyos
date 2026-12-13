import { assert, describe, it } from "@effect/vitest"
import { similarity } from "@envoyos/tide-domain/matching/Similarity"

describe("similarity", () => {
  it.each([
    ["the same words", "ship it today", "ship it today", 1],
    ["case, punctuation and a link aside", "Ship it, today! https://x.com/a", "ship it today", 1],
    ["nothing shared", "ship it today", "never on fridays", 0],
    ["two words of three pairs shared", "ship it today please", "ship it today", 2 / 3],
    ["one word each, the same", "ship", "Ship", 1],
    ["two empty texts", "", "  ", 1],
    ["an empty text and words", "", "ship it", 0],
    ["a leading @mention: ignored", "@sample123 ship it today", "ship it today", 1]
  ])("%s", (_name, a, b, expected) => {
    assert.closeTo(similarity(a, b), expected, 1e-9)
  })
})
