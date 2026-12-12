/** Example memory for the product pages: entries, proposals and their history. Every one is invented. */
import * as DateTime from "effect/DateTime"
import { ConversationId, CycleId, DeviceId, MemoryEventId, MemoryId, XUserId } from "../../examples/domain/Ids.ts"
import { MemoryEvent } from "../../examples/domain/memory/Events.ts"
import { MemoryEntry } from "../../examples/domain/memory/Memory.ts"

import { ACCOUNTS } from "./accounts.ts"
import { ago, hours } from "./x.ts"

const [PERSONAL] = ACCOUNTS
const DEVICE = DeviceId.make("device_01jf8zq3m27ab8c4d5e6f7g8h1")
const AGENT = { kind: "cycle", deviceId: DEVICE } as const

/** The weekly review's cycle, so its entries read "From the Sunday review". */
export const WEEKLY_CYCLE = CycleId.make("cycle_01jf8zq3m27ab8c4d5e6f7g8h2")

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const WEEKLY_CYCLES: ReadonlySet<CycleId> = new Set([WEEKLY_CYCLE])

const entry = (id: string, fields: Partial<ConstructorParameters<typeof MemoryEntry>[0]>) =>
  new MemoryEntry({
    id: MemoryId.make(`memory_01jf8zq3m27ab8c4d5e6f7g8h${id}`),
    scope: "account",
    accountId: PERSONAL.id,
    xUserId: null,
    postId: null,
    kind: "fact",
    field: null,
    text: "",
    data: null,
    status: "active",
    source: "owner",
    evidence: [],
    confidence: null,
    seenCount: 1,
    author: { kind: "owner" },
    supersedes: null,
    retireProposal: null,
    expiresAt: null,
    createdAt: ago(hours(30)),
    updatedAt: ago(hours(30)),
    decidedAt: ago(hours(30)),
    ...fields
  })

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const YOU_FACT = entry("1", {
  scope: "you",
  accountId: null,
  text: "I work on developer tools at a small startup, and I write about TypeScript in my own time."
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const LESSON = entry("2", {
  kind: "lesson",
  text: "Question hooks get twice the replies of statements on this account.",
  source: "skip",
  seenCount: 3,
  author: AGENT,
  evidence: [{ type: "suggestion", id: "suggestion_01jf8zq3m27ab8c4d5e6f7g8h1" }, { type: "stat", id: "replyRate" }]
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const FROM_CHAT = entry("3", {
  kind: "preference",
  text: "Never post before 9 in the morning.",
  source: "chat",
  seenCount: 2,
  author: {
    kind: "ask",
    conversationId: ConversationId.make("conversation_01jf8zq3m27ab8c4d5e6f7g8h1"),
    model: "example"
  },
  evidence: [{ type: "message", quote: "don't ever schedule anything before 9am" }],
  createdAt: ago(hours(3))
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const PILLARS = entry("4", {
  kind: "brief",
  field: "pillars",
  text: "Effect, TypeScript and building in public",
  data: { _tag: "pillars", values: ["Effect", "TypeScript", "Building in public"] }
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const GOAL = entry("5", {
  kind: "brief",
  field: "goal",
  text: "Reach 5,000 followers by the end of June.",
  data: { _tag: "goal", followers: 5000, by: DateTime.makeUnsafe("2027-06-30T00:00:00Z") }
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const CADENCE = entry("6", {
  kind: "brief",
  field: "cadence",
  text: "Two posts and five replies a day, a thread on Sundays.",
  data: { _tag: "cadence", posts: 2, replies: 5, threads: 0, long: 0 }
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const CIRCLE = entry("7", {
  scope: "person",
  accountId: null,
  xUserId: XUserId.make("2001"),
  field: "circle",
  text: "Mira is one of my closest peers in the Effect community.",
  data: { _tag: "circle", name: "inner" }
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const NEVER_REPLY = entry("8", {
  scope: "person",
  accountId: null,
  xUserId: XUserId.make("2002"),
  field: "reply",
  text: "Don't reply to this account: they only argue.",
  data: { _tag: "reply", rule: "never" }
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const CAREFUL_REPLY = entry("9", {
  scope: "person",
  accountId: null,
  xUserId: XUserId.make("2003"),
  field: "reply",
  text: "A former colleague: keep replies friendly and short.",
  data: { _tag: "reply", rule: "careful" }
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const UNTRUSTED = entry("a", {
  scope: "post",
  accountId: PERSONAL.id,
  postId: null,
  kind: "idea",
  text: "The post on typed errors could become a thread on error channels.",
  source: "agent",
  author: { ...AGENT, cycleId: WEEKLY_CYCLE },
  evidence: [{ type: "post", id: "1870000000000000001", quote: "error channels are the docs", untrusted: true }]
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const RETIRED = entry("b", {
  kind: "preference",
  text: "Use emoji in thread openers.",
  status: "retired",
  source: "edit",
  seenCount: 2,
  author: AGENT
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const PROPOSED = entry("c", {
  kind: "lesson",
  status: "proposed",
  text: "Posts with a screenshot of code do better than plain text on weekdays.",
  source: "agent",
  author: { ...AGENT, cycleId: WEEKLY_CYCLE },
  evidence: [{ type: "stat", id: "impressionsByMedia" }, { type: "post", id: "1870000000000000002" }],
  decidedAt: null
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const RETIRE_PROPOSED = entry("d", {
  kind: "preference",
  text: "Keep replies under two lines.",
  source: "note",
  author: AGENT,
  retireProposal: {
    why: "Your last six replies were longer and did better.",
    by: AGENT,
    at: ago(hours(5))
  }
})

const event = (id: string, at: number, data: MemoryEvent["data"], by: MemoryEvent["by"] = { kind: "owner" }) =>
  new MemoryEvent({
    id: MemoryEventId.make(`mevent_01jf8zq3m27ab8c4d5e6f7g8h${id}`),
    memoryId: LESSON.id,
    at: ago(hours(at)),
    by,
    data
  })

/**
 * A lesson's life, newest first, each with the entry's text.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const HISTORY: ReadonlyArray<{ readonly event: MemoryEvent; readonly text: string }> = [
  {
    event: event("4", 1, { kind: "retired", why: "Replaced by a sharper lesson.", supersededBy: PROPOSED.id }),
    text: RETIRED.text
  },
  {
    event: event("3", 6, {
      kind: "edited",
      before: { text: "Question hooks work.", data: null },
      after: { text: LESSON.text, data: null }
    }),
    text: LESSON.text
  },
  { event: event("2", 20, { kind: "reinforced", evidence: [], seenCount: 3 }, AGENT), text: LESSON.text },
  { event: event("5", 26, { kind: "rejected", why: "Only one post said so." }), text: PROPOSED.text },
  { event: event("1", 30, { kind: "created", status: "proposed" }, AGENT), text: "Question hooks work." }
]
