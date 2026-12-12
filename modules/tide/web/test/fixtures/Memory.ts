// A memory entry to build tests from: an active fact about the owner, changed by what each test names.
import { MemoryId } from "@envoyos/tide-domain/Ids"
import { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import * as DateTime from "effect/DateTime"

export const memoryOf = (n: number, fields: Partial<MemoryEntry> = {}): MemoryEntry =>
  new MemoryEntry({
    id: MemoryId.make(`memory_01jf8zq3m27ab8c4d5e6f7g8h${n}`),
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
    createdAt: DateTime.makeUnsafe("2026-12-10T10:00:00Z"),
    updatedAt: DateTime.makeUnsafe("2026-12-10T10:00:00Z"),
    decidedAt: DateTime.makeUnsafe("2026-12-10T10:00:00Z"),
    ...fields
  })
