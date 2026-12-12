import { assert, describe, it } from "@effect/vitest"
import { XPostId } from "@envoyos/tide-domain/Ids"

import { composeUrl } from "../../../../src/tide/suggestions/compose-url.ts"

const TARGET = XPostId.make("1866")

describe("composeUrl", () => {
  it("a reply opens the post it answers, to be typed there", () => {
    assert.strictEqual(composeUrl("reply", "an angle", TARGET), "https://x.com/i/status/1866")
  })

  it("a reply to a mention opens the mention", () => {
    assert.strictEqual(composeUrl("mentionReply", "an angle", TARGET), "https://x.com/i/status/1866")
  })

  it("a quote opens the composer with the text and the quoted post", () => {
    assert.strictEqual(
      composeUrl("quote", "So true", TARGET),
      "https://x.com/intent/post?text=So+true&url=https%3A%2F%2Fx.com%2Fi%2Fstatus%2F1866"
    )
  })

  it("a post opens the composer with its text", () => {
    assert.strictEqual(
      composeUrl("post", "Shipping & learning", null),
      "https://x.com/intent/post?text=Shipping+%26+learning"
    )
  })
})
