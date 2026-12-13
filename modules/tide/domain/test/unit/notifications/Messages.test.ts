import { assert, describe, it } from "@effect/vitest"
import { CycleId, XPostId } from "@envoyos/tide-domain/Ids"
import {
  briefMessage,
  captureNudgeMessage,
  escapeMarkdown,
  openInX,
  reminderMessage
} from "@envoyos/tide-domain/notifications/Messages"
import * as DateTime from "effect/DateTime"

describe("escapeMarkdown", () => {
  it("characters that start emphasis, code or links are escaped", () => {
    assert.strictEqual(
      escapeMarkdown("viewer_one *hi* `x` [a]<b>~|\\"),
      "viewer\\_one \\*hi\\* \\`x\\` \\[a\\]\\<b\\>\\~\\|\\\\"
    )
  })

  it("plain text is unchanged", () => {
    assert.strictEqual(escapeMarkdown("Typed errors, for everyone."), "Typed errors, for everyone.")
  })
})

describe("openInX", () => {
  it.each(
    [
      [
        "a post: compose with its text",
        { kind: "post", draft: { kind: "post", text: "Typed errors" }, targetPostId: null },
        "https://x.com/intent/post?text=Typed%20errors"
      ],
      [
        "a thread: compose with its first part",
        {
          kind: "thread",
          draft: { kind: "thread", parts: [{ text: "Part one" }, { text: "Part two" }] },
          targetPostId: null
        },
        "https://x.com/intent/post?text=Part%20one"
      ],
      [
        "a quote: compose with its text and the quoted post",
        { kind: "quote", draft: { kind: "quote", text: "Agreed" }, targetPostId: "2130484736355393771" },
        "https://x.com/intent/post?text=Agreed&url=https%3A%2F%2Fx.com%2Fi%2Fstatus%2F2130484736355393771"
      ],
      [
        "a reply with ready text: open the composer on the original post",
        { kind: "reply", draft: { kind: "reply", angle: "Ask why", text: "Why now?" }, targetPostId: "123" },
        "https://x.com/intent/post?text=Why%20now%3F&in_reply_to=123"
      ],
      [
        "a reply with only an angle: the post to reply to",
        { kind: "reply", draft: { kind: "reply", angle: "An angle" }, targetPostId: "2130484736355393771" },
        "https://x.com/i/status/2130484736355393771"
      ],
      [
        "a reply to a mention: the mention",
        {
          kind: "mentionReply",
          draft: { kind: "mentionReply", angle: "An angle" },
          targetPostId: "2130484736355393771"
        },
        "https://x.com/i/status/2130484736355393771"
      ],
      ["a video idea: nowhere", {
        kind: "videoIdea",
        draft: { kind: "videoIdea", hook: "An idea", beats: ["One"] },
        targetPostId: null
      }, null],
      ["a visual: nowhere", { kind: "visual", draft: { kind: "visual", brief: "An idea" }, targetPostId: null }, null],
      ["an article: nowhere", {
        kind: "article",
        draft: { kind: "article", title: "An idea", parts: [{ text: "Body" }] },
        targetPostId: null
      }, null]
    ] as const
  )("%s", (_, suggestion, expected) => {
    assert.strictEqual(openInX(suggestion), expected)
  })
})

describe("reminderMessage", () => {
  it("a post: the account, the time and the draft quoted", () => {
    const message = reminderMessage({
      handle: "sample123",
      time: "14:30",
      kind: "post",
      text: "Typed errors",
      parts: [],
      why: null,
      images: 0
    })

    assert.strictEqual(message, "**Time to post on @sample123** (14:30), a post.\n\n> Typed errors")
  })

  it("a reply: says it's time to reply and the text is an angle to write from", () => {
    const message = reminderMessage({
      handle: "sample123",
      time: "14:30",
      kind: "reply",
      text: "Ask about the layers",
      parts: [],
      why: null,
      images: 0
    })

    assert.strictEqual(
      message,
      "**Time to reply on @sample123** (14:30).\n\nThe angle to write from, in your own words:\n> Ask about the layers"
    )
  })

  it("a thread: each part after the first, numbered", () => {
    const message = reminderMessage({
      handle: "sample123",
      time: "tomorrow at 09:00",
      kind: "thread",
      text: "Why types matter",
      parts: ["Why types matter", "They catch bugs", "And document intent"],
      why: null,
      images: 0
    })

    assert.strictEqual(
      message,
      "**Time to post on @sample123** (tomorrow at 09:00), a thread.\n\n> Why types matter\n\n" +
        "Part 2:\n> They catch bugs\n\nPart 3:\n> And document intent"
    )
  })

  it("a why: a line saying why now", () => {
    const message = reminderMessage({
      handle: "sample123",
      time: "14:30",
      kind: "post",
      text: "Typed errors",
      parts: [],
      why: "Effect 4 shipped today",
      images: 0
    })

    assert.strictEqual(
      message,
      "**Time to post on @sample123** (14:30), a post.\n\n> Typed errors\n\nWhy now: Effect 4 shipped today"
    )
  })

  it.each([
    [1, "The image is attached."],
    [2, "The images are attached."]
  ])("%s images: %s", (images, line) => {
    const message = reminderMessage({
      handle: "sample123",
      time: "14:30",
      kind: "post",
      text: "Typed errors",
      parts: [],
      why: null,
      images
    })

    assert.strictEqual(message, `**Time to post on @sample123** (14:30), a post.\n\n> Typed errors\n\n${line}`)
  })

  it("a handle with an underscore: escaped", () => {
    const message = reminderMessage({
      handle: "viewer_one",
      time: "14:30",
      kind: "post",
      text: "Hi",
      parts: [],
      why: null,
      images: 0
    })

    assert.strictEqual(message, "**Time to post on @viewer\\_one** (14:30), a post.\n\n> Hi")
  })
})

describe("briefMessage", () => {
  it("puts the last cycle's summary first", () => {
    const message = briefMessage("sample123", {
      lastCycle: {
        id: CycleId.make("cycle_01m9jt577neh7r00j7d1np9pfv"),
        finishedAt: DateTime.makeUnsafe("2026-12-11T07:00:00Z"),
        summary: "A quiet day"
      },
      sections: [
        { kind: "waiting", title: "Reply to", items: [{ text: "Alice asked about layers" }, { text: "Bob's thread" }] }
      ]
    })

    assert.strictEqual(
      message,
      "**Today on [@sample123](https://x.com/sample123)**\n\nA quiet day\n\n**Reply to**\n- Alice asked about layers\n- Bob's thread"
    )
  })

  it("a section without items: left out", () => {
    const message = briefMessage("sample123", {
      lastCycle: null,
      sections: [
        { kind: "waiting", title: "Reply to", items: [] },
        { kind: "plan", title: "Post", items: [{ text: "Typed errors", postId: XPostId.make("123") }] }
      ]
    })

    assert.strictEqual(
      message,
      "**Today on [@sample123](https://x.com/sample123)**\n\n**Post**\n- Typed errors [View post](https://x.com/i/status/123)"
    )
  })

  it("a section of seven items: the first two", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ text: `Item ${i + 1}` }))

    const message = briefMessage("sample123", { lastCycle: null, sections: [{ kind: "plan", title: "Post", items }] })

    assert.strictEqual(message, "**Today on [@sample123](https://x.com/sample123)**\n\n**Post**\n- Item 1\n- Item 2")
  })
})

describe("captureNudgeMessage", () => {
  it("an account not captured: says so", () => {
    assert.strictEqual(
      captureNudgeMessage({ notCaptured: ["sample123"], staleAnalytics: [] }),
      "tide hasn't seen @sample123 today. Open X with the extension on to catch up."
    )
  })

  it("stale analytics: says so", () => {
    assert.strictEqual(
      captureNudgeMessage({ notCaptured: [], staleAnalytics: ["sample123"] }),
      "The analytics of @sample123 are a week old. Open X's analytics page to refresh them."
    )
  })

  it("both, for several accounts: two paragraphs", () => {
    assert.strictEqual(
      captureNudgeMessage({ notCaptured: ["one", "two"], staleAnalytics: ["three"] }),
      "tide hasn't seen @one, @two today. Open X with the extension on to catch up.\n\n" +
        "The analytics of @three are a week old. Open X's analytics page to refresh them."
    )
  })
})
