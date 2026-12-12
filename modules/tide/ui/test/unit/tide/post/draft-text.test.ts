import { assert, describe, it } from "@effect/vitest"

import { draftTextParts } from "../../../../src/tide/post/draft-text.ts"

describe("draftTextParts", () => {
  it("plain text is one run, line breaks kept", () => {
    assert.deepStrictEqual(draftTextParts("One line.\n\nAnother."), [{ kind: "text", text: "One line.\n\nAnother." }])
  })

  it("an empty draft has no runs", () => {
    assert.deepStrictEqual(draftTextParts(""), [])
  })

  it("a mention, a hashtag and a cashtag are their own runs", () => {
    assert.deepStrictEqual(draftTextParts("Thanks @mira_dev for #effect on $NVDA"), [
      { kind: "text", text: "Thanks " },
      { kind: "mention", text: "@mira_dev" },
      { kind: "text", text: " for " },
      { kind: "hashtag", text: "#effect" },
      { kind: "text", text: " on " },
      { kind: "cashtag", text: "$NVDA" }
    ])
  })

  it("an email address is not a mention", () => {
    assert.deepStrictEqual(draftTextParts("mail me@example"), [{ kind: "text", text: "mail me@example" }])
  })

  it("a link drops its scheme and its closing full stop", () => {
    assert.deepStrictEqual(draftTextParts("Read https://www.effect.website/docs."), [
      { kind: "text", text: "Read " },
      { kind: "url", text: "effect.website/docs" },
      { kind: "text", text: "." }
    ])
  })

  it("a long link is cut at 25 characters", () => {
    assert.deepStrictEqual(draftTextParts("https://github.com/vmnog/calendarcn/blob/main/README.md"), [
      { kind: "url", text: "github.com/vmnog/calendar…" }
    ])
  })

  it("a bare domain is a link", () => {
    assert.deepStrictEqual(draftTextParts("see tide.dev now"), [
      { kind: "text", text: "see " },
      { kind: "url", text: "tide.dev" },
      { kind: "text", text: " now" }
    ])
  })

  it("a number with a dollar sign is not a cashtag", () => {
    assert.deepStrictEqual(draftTextParts("costs $5"), [{ kind: "text", text: "costs $5" }])
  })
})
