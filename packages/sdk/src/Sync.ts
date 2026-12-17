/**
 * Device-scoped, revision-checked JSON document replication. Null denotes a tombstone.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { OperationId } from "./Identifiers.ts"

const uuid = Schema.String.check(Schema.isUUID())
const offset = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/**
 * Server-issued generation and committed high-water mark.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Cursor = Schema.Struct({ generation: uuid, offset })

/**
 * The client sends its last durably applied cursor. Null requests a full replacement.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Pull = Schema.Struct({ device: uuid, cursor: Schema.NullOr(Cursor) })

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
 * Replace the local snapshot on reset. Keep edits queued separately until acknowledged.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Changes = Schema.Struct({
  cursor: Cursor,
  reset: Schema.Boolean,
  documents: Schema.Array(Document)
})

/**
 * Conflicts retain the attempted write and the remote head for explicit resolution.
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
