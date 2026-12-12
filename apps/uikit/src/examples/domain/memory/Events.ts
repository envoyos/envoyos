/**
 * The history of a memory entry: every change, who made it and when, kept for good.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { MemoryEventId, MemoryId } from "../Ids.ts"
import { Origin } from "../Origin.ts"
import { Evidence, MemoryData, MemoryStatus } from "./Memory.ts"

const Snapshot = Schema.Struct({ text: Schema.String, data: Schema.NullOr(MemoryData) })

/**
 * What happened to an entry: made (with its status), reinforced or contradicted (with the evidence and the new
 * count), edited (before and after), promoted, returned to proposals, rejected, proposed for retiring, retired (by whom it was replaced, if
 * anything), restored, or expired (past its time, or a proposal untouched).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryEventData = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("created"), status: MemoryStatus }),
  Schema.Struct({ kind: Schema.Literal("reinforced"), evidence: Schema.Array(Evidence), seenCount: Schema.Int }),
  Schema.Struct({ kind: Schema.Literal("contradicted"), evidence: Schema.Array(Evidence), seenCount: Schema.Int }),
  Schema.Struct({ kind: Schema.Literal("edited"), before: Snapshot, after: Snapshot }),
  Schema.Struct({ kind: Schema.Literal("promoted") }),
  Schema.Struct({ kind: Schema.Literal("demoted") }),
  Schema.Struct({ kind: Schema.Literal("rejected"), why: Schema.NullOr(Schema.String) }),
  Schema.Struct({ kind: Schema.Literal("retireProposed"), why: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal("retired"),
    why: Schema.NullOr(Schema.String),
    supersededBy: Schema.NullOr(MemoryId)
  }),
  Schema.Struct({ kind: Schema.Literal("restored") }),
  Schema.Struct({ kind: Schema.Literal("expired"), reason: Schema.Literals(["expiresAt", "untouched"]) })
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryEventData = typeof MemoryEventData.Type

/**
 * Every kind of {@link MemoryEventData}, for filtering history without reading the data.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const MemoryEventKind = Schema.Literals([
  "created",
  "reinforced",
  "contradicted",
  "edited",
  "promoted",
  "demoted",
  "rejected",
  "retireProposed",
  "retired",
  "restored",
  "expired"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type MemoryEventKind = typeof MemoryEventKind.Type

/**
 * One change in a memory entry's life.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class MemoryEvent extends Schema.Class<MemoryEvent>("@envoyos/uikit/examples/domain/memory/Events/MemoryEvent")({
  id: MemoryEventId,
  memoryId: MemoryId,
  at: Schema.DateTimeUtc,
  by: Origin,
  data: MemoryEventData
}) {}
