// Memory for the UI's tests: one fact the owner wrote on 11 December 2026 at noon UTC, changed field by field where a
// test needs it. Noon keeps its day the same in every time zone a test machine may run in.
import type { MemoryId } from "@envoyos/tide-domain/Ids"
import { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import * as DateTime from "effect/DateTime"

const NOON = DateTime.makeUnsafe("2026-12-11T12:00:00Z")

/** An active fact about the owner, written by them. */
export const memoryEntry = (fields: Partial<MemoryEntry> = {}): MemoryEntry =>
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
    createdAt: NOON,
    updatedAt: NOON,
    decidedAt: NOON,
    ...fields
  })
