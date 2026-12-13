import { assert, describe, it } from "@effect/vitest"
import {
  homeMessage,
  learnedMessage,
  matchMessage,
  memoryMessage,
  morningBriefMessage,
  proposalsMessage,
  spendMessage,
  waitingMessage
} from "@envoyos/tide-domain/telegram/Messages"

describe("morningBriefMessage", () => {
  it("keeps account sections and links X profiles even with a long generated summary", () => {
    const message = morningBriefMessage({
      text: "Start with @sam_one. Another paragraph about @other.",
      accounts: ["**Your posts**"],
      waiting: 0
    })
    assert.strictEqual(
      message,
      "**Your morning brief**\n\nStart with [@sam\\_one](https://x.com/sam_one).\n\n**Your posts**"
    )
  })

  it("shows each account's facts when the model wrote no lines", () => {
    const message = morningBriefMessage({
      text: null,
      accounts: ["**Today on @envoy1084**\n\n- 2 replies"],
      waiting: 1
    })

    assert.strictEqual(
      message,
      "**Your morning brief**\n\n1 person is waiting for an answer.\n\n**Today on @envoy1084**\n\n- 2 replies"
    )
  })
})

describe("matchMessage", () => {
  it("quotes the post and what was kept", () => {
    const message = matchMessage({
      account: "envoy_1084",
      posted: "Typed errors\nare great",
      kept: "Typed errors rock"
    })

    assert.strictEqual(
      message,
      "**Is this the post?** @envoy\\_1084 posted:\n\n> Typed errors are great\n\nIt looks like what you kept:\n\n" +
        "> Typed errors rock"
    )
  })
})

describe("learnedMessage", () => {
  it("numbers what was saved and promoted, and counts the rest", () => {
    const message = learnedMessage({
      entries: [{ text: "No em dashes", was: "created" }, { text: "Cap is a co-founder", was: "promoted" }],
      more: 1
    })

    assert.strictEqual(
      message,
      "**What tide learned this cycle**\n\n1. Saved: No em dashes\n2. Now active: Cap is a co-founder\n\n" +
        "And 1 more entry in Memory.\n\nUndo what's wrong."
    )
  })
})

describe("proposalsMessage", () => {
  it("says one proposal in the singular", () => {
    assert.strictEqual(
      proposalsMessage({ count: 1, oldestDays: 4 }),
      "1 memory proposal is waiting, the oldest for 4 days. Accept or reject them with /memory or in Settings."
    )
  })
})

describe("homeMessage", () => {
  it("lists each account's counts and progress", () => {
    const message = homeMessage([
      { account: "envoy1084", open: 4, waiting: 2, windows: 1, progress: "1 of 2 posts and 3 of 10 replies today." },
      { account: "tide_app", open: 1, waiting: 0, windows: 0, progress: null }
    ])

    assert.strictEqual(
      message,
      "**Home**\n\n**@envoy1084**: 4 suggestions open, 2 waiting, 1 reply window open.\n" +
        "1 of 2 posts and 3 of 10 replies today.\n\n**@tide\\_app**: 1 suggestion open, 0 waiting, 0 reply windows open."
    )
  })

  it("says there are no accounts yet", () => {
    assert.strictEqual(homeMessage([]), "You have no accounts in tide yet. Add one in Settings, Accounts.")
  })
})

describe("waitingMessage", () => {
  it("numbers the people waiting and counts the rest", () => {
    const message = waitingMessage([
      { person: "ana", account: "envoy1084", days: 2 },
      { person: "cap", account: "envoy1084", days: 0 }
    ], 3)

    assert.strictEqual(
      message,
      "**Waiting for an answer**\n\n1. @ana on @envoy1084, 2 days\n2. @cap on @envoy1084, today\n\nAnd 3 more in People."
    )
  })

  it("says nobody waits", () => {
    assert.strictEqual(waitingMessage([], 0), "Nobody is waiting for an answer.")
  })
})

describe("memoryMessage", () => {
  it("numbers the proposals for their buttons", () => {
    assert.strictEqual(
      memoryMessage(["No em dashes", "Cap is a co-founder"], 0),
      "**Proposals waiting**\n\n1. No em dashes\n2. Cap is a co-founder"
    )
  })
})

describe("spendMessage", () => {
  it("says the day's and month's spend against the caps, by job", () => {
    const message = spendMessage({
      day: { spent: 1_250_000, cap: 8_000_000 },
      month: { spent: 21_500_000, cap: 150_000_000 },
      jobs: [{ label: "Ask tide", spent: 1_000_000 }, { label: "Reply windows", spent: 250_000 }]
    })

    assert.strictEqual(
      message,
      "**AI spend**\n\nToday $1.25 of $8.00. This month $21.50 of $150.00.\n\n- Ask tide: $1.00\n- Reply windows: $0.25"
    )
  })
})
