// Memory for the domain's tests: one entry the owner wrote on 1 December 2026, changed field by field where a test
// needs it, and a world with something in every section of the context.
import type { AccountId, MemoryId } from "@envoyos/tide-domain/Ids"
import type { ContextWorld } from "@envoyos/tide-domain/memory/Context"
import { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import * as DateTime from "effect/DateTime"

const ACCOUNT = "account_01jf8zq3m27ab8c4d5e6f7g8h1" as AccountId

/** An active fact about the owner, written by them on 1 December 2026 at 09:00 UTC. */
export const ownerFact = (fields: Partial<MemoryEntry> = {}): MemoryEntry =>
  new MemoryEntry({
    id: "memory_01jf8zq3m27ab8c4d5e6f7g8h1" as MemoryId,
    scope: "you",
    accountId: null,
    xUserId: null,
    postId: null,
    kind: "fact",
    field: null,
    text: "I work at Namespace.",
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
    createdAt: DateTime.makeUnsafe("2026-12-01T09:00:00Z"),
    updatedAt: DateTime.makeUnsafe("2026-12-01T09:00:00Z"),
    decidedAt: DateTime.makeUnsafe("2026-12-01T09:00:00Z"),
    ...fields
  })

/** The context's world for @envoy1084 on 11 December 2026, with every section filled. */
export const fullWorld: ContextWorld = {
  day: "2026-12-11",
  account: { id: ACCOUNT, handle: "envoy1084" },
  you: [ownerFact()],
  brief: [
    { field: "focus", text: "Grow to 10k with Effect content" },
    { field: "voice", text: "Plain, technical, no hype" },
    { field: "pillars", text: "Effect, TypeScript" }
  ],
  goal: { followers: 10_000, by: "2027-03-01", now: 4210 },
  cadence: {
    target: { _tag: "cadence", posts: 2, replies: 5, threads: 1, long: 0 },
    progress: {
      posts: { done: 1, target: 2 },
      replies: { done: 3, target: 5 },
      threads: { done: 1, target: 1 },
      long: { done: 0, target: 0 }
    }
  },
  rules: [
    ownerFact({
      id: "memory_01jf8zq3m27ab8c4d5e6f7g8h2" as MemoryId,
      scope: "account",
      accountId: ACCOUNT,
      kind: "lesson",
      text: "Question hooks work.",
      seenCount: 4,
      evidence: [{ type: "stat", id: "results:byTag:hook=question" }]
    }),
    ownerFact({
      id: "memory_01jf8zq3m27ab8c4d5e6f7g8h3" as MemoryId,
      scope: "account",
      kind: "preference",
      text: "No em dashes."
    })
  ],
  proposed: [
    ownerFact({
      id: "memory_01jf8zq3m27ab8c4d5e6f7g8h4" as MemoryId,
      kind: "lesson",
      status: "proposed",
      text: "Threads do better on Sundays."
    })
  ],
  examples: {
    rewrites: [{ before: "Effect is great — try it", after: "Effect is great, try it" }],
    posts: [{ text: "Ship the boring parts first.", why: "seen by 12,400" }]
  },
  feedback: {
    counts: { kept: 4, skipped: 1 },
    skips: [{ kind: "reply", text: "Nice!", reasons: ["notMyVoice"], note: null }],
    edits: [],
    notes: ["Say it like a founder"]
  },
  people: [{ handle: "cap", name: "Cap", lines: ["My founder", "Circle: inner"] }],
  ideas: [
    ownerFact({ id: "memory_01jf8zq3m27ab8c4d5e6f7g8h5" as MemoryId, kind: "idea", text: "A thread on layers." })
  ],
  lastCycle: { day: "2026-12-10", summary: "Wrote 3 replies and a post." }
}

/** The world with nothing in it, on 11 December 2026. */
export const emptyWorld: ContextWorld = {
  day: "2026-12-11",
  account: null,
  you: [],
  brief: [],
  goal: null,
  cadence: null,
  rules: [],
  proposed: [],
  examples: { rewrites: [], posts: [] },
  feedback: null,
  people: [],
  ideas: [],
  lastCycle: null
}
