import { assert, describe, it } from "@effect/vitest"
import { AccountId, XPostId } from "@envoyos/tide-domain/Ids"
import { charactersLeft, replyInput } from "../../../src/lib/draftReply.ts"

const MINE = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1")
const POST = XPostId.make("1860000000000010001")

describe("replyInput", () => {
  it("a reply to the post, its text trimmed as the angle", () => {
    assert.deepStrictEqual(replyInput({ account: MINE, text: "  Same here.\n" }, POST), {
      account: MINE,
      kind: "reply",
      draft: { kind: "reply", angle: "Same here." },
      targetPostId: POST
    })
  })

  it("past 280 characters: the whole text as the ready reply, its start as the angle", () => {
    const text = `${"a".repeat(279)} tail`

    assert.deepStrictEqual(replyInput({ account: MINE, text }, POST).draft, {
      kind: "reply",
      angle: "a".repeat(279),
      text
    })
  })
})

describe("charactersLeft", () => {
  it("counts as X counts, by code point, without the spaces around", () => {
    assert.strictEqual(charactersLeft(" 👋 hi "), 276)
  })

  it("uses the Premium allowance for a long reply with a link", () => {
    assert.strictEqual(charactersLeft("a".repeat(5000) + " https://example.com", 25_000), 19976)
  })

  it("past the limit: negative", () => {
    assert.strictEqual(charactersLeft("a".repeat(290)), -10)
  })
})
