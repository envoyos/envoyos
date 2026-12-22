/**
 * Device-scoped, revision-checked JSON document replication. Null denotes a tombstone.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { OperationId, Uuid } from "./Identifiers.ts"

const uuid = Uuid
const offset = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/**
 * Server-issued generation and committed high-water mark.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Cursor = Schema.Struct({ generation: uuid, offset })

/**
 * The client sends its last durably applied cursor. Null requests a full replacement. To read the next page of a
 * response whose `next` was set, repeat the same cursor with `page` set to that response's generation and `next`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Pull = Schema.Struct({
  device: uuid,
  cursor: Schema.NullOr(Cursor),
  page: Schema.optionalKey(Schema.Struct({ generation: uuid, after: offset }))
})

/**
 * Each edit has a unique operation ID. Retry the original payload unchanged after a lost reply.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Mutation = Schema.Struct({
  device: uuid,
  operation: OperationId,
  id: uuid,
  base: offset,
  value: Schema.Json
})

/**
 * Latest remote state of a single document, including deletions.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Document = Schema.Struct({ id: uuid, revision: offset, value: Schema.Json })

/**
 * One page of changes in revision order. `reset` marks the first page of a full replacement. `next` is the last
 * revision of a full page, and null on the last page. Apply every page, then store the last page's `cursor`. A reset
 * that arrives while paging starts the replacement again. Keep edits queued separately until acknowledged.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Changes = Schema.Struct({
  cursor: Cursor,
  reset: Schema.Boolean,
  documents: Schema.Array(Document),
  next: Schema.NullOr(offset)
})

/**
 * Conflicts retain the attempted write and the remote head for explicit resolution. Every outcome is receipted:
 * replaying an operation returns its outcome again, and reusing its ID with another payload fails.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Outcome = Schema.Union([
  Schema.TaggedStruct("Accepted", { operation: OperationId, revision: offset }),
  Schema.TaggedStruct("Conflict", { attempted: Mutation, current: Schema.NullOr(Document) })
])

/**
 * Device status visible to its owner.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Device = Schema.Struct({ device: uuid, checkpoint: offset, revoked: Schema.Boolean })

/**
 * Reauthorization cannot change an existing device's owner or revive a revoked ID.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class SyncRejected extends Schema.TaggedError<SyncRejected>()("SyncRejected", {
  reason: Schema.Literals(["Revoked", "ReusedOperation", "InvalidDocument", "UnknownDevice"])
}) {}
