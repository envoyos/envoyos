import { assert, describe, it } from "@effect/vitest"
import { estimateTokens } from "@envoyos/tide-domain/text/Tokens"

describe("estimateTokens", () => {
  it.each([
    ["the empty string", "", 0],
    ["4 characters", "abcd", 1],
    ["5 characters, rounded up", "abcde", 2],
    // UTF-16 length on purpose: an emoji outside the BMP is 2 code units.
    ["an emoji and 2 letters", "😀ab", 1],
    ["an emoji and 3 letters", "😀abc", 2]
  ])("%s: %i", (_name, text, expected) => {
    assert.strictEqual(estimateTokens(text), expected)
  })
})
