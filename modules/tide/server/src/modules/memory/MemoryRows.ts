import type { AccountId, MemoryEventId, MemoryId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { MemoryEvent } from "@envoyos/tide-domain/memory/Events"
import { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import type { memory, memoryEvents } from "./tables.ts"

/**
 * A row of `memory`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Row = typeof memory.$inferSelect

/**
 * A memory row as the domain's entry.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const toEntry = (row: Row) =>
  new MemoryEntry({
    id: row.id as MemoryId,
    scope: row.scope,
    accountId: row.accountId as AccountId | null,
    xUserId: row.xUserId as XUserId | null,
    postId: row.postId as XPostId | null,
    kind: row.kind,
    field: row.field,
    text: row.text,
    data: row.data,
    status: row.status,
    source: row.source,
    evidence: row.evidence,
    confidence: row.confidence,
    seenCount: row.seenCount,
    author: row.author,
    supersedes: row.supersedes as MemoryId | null,
    retireProposal: row.retireProposal,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    decidedAt: row.decidedAt
  })

/**
 * A `memory_events` row as the domain's event.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const toEvent = (row: typeof memoryEvents.$inferSelect) =>
  new MemoryEvent({
    id: row.id as MemoryEventId,
    memoryId: row.memoryId as MemoryId,
    at: row.at,
    by: row.by,
    data: row.data
  })
