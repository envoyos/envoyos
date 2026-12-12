/** Example Ask tide for the product pages: angles of each kind and a conversation's turns. Every one is invented. */
import type { Angle } from "../../examples/domain/ask/Angles.ts"
import { MemoryEntry } from "../../examples/domain/memory/Memory.ts"
import type { AskTurnView } from "../../examples/tide/ask/ask-thread.tsx"

import { FROM_CHAT } from "./memory.ts"

/**
 * A memory Ask proposed from what the owner said: "Save this?".
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const ASK_PROPOSAL = new MemoryEntry({ ...FROM_CHAT, status: "proposed", decidedAt: null })

export const ANGLES: Readonly<Record<Angle["kind"], Angle>> = {
  reply: {
    id: "call_1:0",
    kind: "reply",
    text: "Same here. The boring fix was the one that moved the number. What did you try first?",
    why: "Agrees, then asks back, which tends to get a reply."
  },
  quote: {
    id: "call_1:1",
    kind: "quote",
    text: "This is the part people skip, and it's the only part that matters.",
    why: "A quote puts it in front of your own followers."
  },
  post: {
    id: "call_1:2",
    kind: "post",
    text: "Small wins this week: one bug fixed, two customers back, zero meetings.",
    why: "Your own take, no need to answer anyone."
  },
  thread: {
    id: "call_1:3",
    kind: "thread",
    text: "What shipping every Friday for a year taught me:",
    parts: [
      "What shipping every Friday for a year taught me:",
      "1. Small beats perfect.",
      "2. Say what changed, every time.",
      "3. Ask what broke."
    ],
    why: "Turns the point into your own story."
  }
}

/** The owner's version of each kind, for "with an owner's edit". */
export const EDITS = {
  reply: { kind: "reply", angle: "Same. The boring fix won. What did you try first?" },
  quote: { kind: "quote", text: "The part everyone skips is the whole job." },
  post: { kind: "post", text: "Small wins: one bug, two customers back, no meetings." },
  thread: {
    kind: "thread",
    parts: [
      { text: "A year of Friday ships, in three lines:" },
      { text: "Small beats perfect." },
      { text: "Say what changed." }
    ]
  }
} as const

const YOU: AskTurnView = { _tag: "You", id: "you-1", text: "Give me two or three angles to answer this." }
const NOTE: AskTurnView = { _tag: "You", id: "you-1", text: "Don't ever schedule anything before 9am." }

const TOOLS = {
  _tag: "Tools",
  id: "tide:0",
  rows: [
    { id: "call_0", words: "Read the post and 12 replies", state: "done" },
    { id: "call_1", words: "Read what tide knows for @mira_builds", state: "done" }
  ]
} as const

const ANSWER =
  "Three ways in: a reply that asks back, a quote for your own followers, and a thread if you want to make " +
  "it yours."

/**
 * A finished turn: tools, angles, its words.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const ANSWERED: ReadonlyArray<AskTurnView> = [YOU, {
  _tag: "Tide",
  id: "tide",
  blocks: [
    TOOLS,
    { _tag: "Angles", id: "angles", angles: [ANGLES.reply, ANGLES.quote] },
    { _tag: "Text", id: "tide:2", text: ANSWER }
  ],
  status: "done",
  error: null
}]

/**
 * A turn that offers to remember what the owner said.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const WITH_PROPOSAL: ReadonlyArray<AskTurnView> = [NOTE, {
  _tag: "Tide",
  id: "tide",
  blocks: [
    { _tag: "Text", id: "tide:0", text: "Noted. Nothing before 9 in the morning." },
    { _tag: "Proposal", id: "memory", entry: ASK_PROPOSAL }
  ],
  status: "done",
  error: null
}]

/**
 * Cut off part way: what streamed stays.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const INTERRUPTED: ReadonlyArray<AskTurnView> = [YOU, {
  _tag: "Tide",
  id: "tide",
  blocks: [TOOLS, { _tag: "Text", id: "tide:1", text: "Three ways in: a reply that" }],
  status: "interrupted",
  error: null
}]

/**
 * A turn that failed, with Try again.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const FAILED: ReadonlyArray<AskTurnView> = [YOU, {
  _tag: "Tide",
  id: "tide",
  blocks: [{
    _tag: "Tools",
    id: "tide:0",
    rows: [{ id: "call_0", words: "Couldn't finish reading the post", state: "failed" }]
  }],
  status: "error",
  error: "Ask tide couldn't finish this answer. Try again in a moment."
}]

/**
 * Over budget: Ask answers in words, with no model call.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const OVER_BUDGET: ReadonlyArray<AskTurnView> = [YOU, {
  _tag: "Tide",
  id: "tide",
  blocks: [{
    _tag: "Text",
    id: "tide:0",
    text:
      "You've used today's budget for tide's models. Ask is back at midnight UTC, or raise the budget in Settings, AI."
  }],
  status: "done",
  error: null
}]

/** Words of the answer, for the streaming demo. */
export const STREAMED_WORDS = ANSWER.split(/(?<= )/)

/** The tools a turn used, for the streaming demo. */
export const TOOLS_BLOCK = TOOLS
