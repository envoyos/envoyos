import { RebuildReport, RebuildSelection } from "@envoyos/tide-domain/capture/Rebuild"
import { boolean, foreignKey, index, integer, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * Batches the extension uploaded. The batch itself (every record but those tide must refuse, including records it
 * couldn't read as records) is in object storage at `storage_key`, stored before anything parses it and kept for the
 * user's capture retention (forever by default), so every table read from it can be rebuilt. The row says what was
 * kept and how parsing went: `stored` until parsed; `parsed` when everything read; `partial` when some items failed
 * or some records couldn't be read (`quarantined`); `failed` when parsing stopped (`error` says why); `quarantined`
 * when no record could be read. `parser_version` is the parser that last read it. A batch id is stored once per user.
 * `attributed` is false while some record's X account isn't one of the user's accounts: adding that account re-parses
 * the batch. `account_ids` are the user's accounts its records belonged to, set by parsing: what capture health reads
 * per account. `captured_from` and `captured_to` span its records' times (clamped to when it arrived); `flags` notes
 * what was odd about it (`clockSkew`: records stamped after it arrived).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const captures = tideSchema.table("captures", {
  userId: userId(),
  id: typeId("capture")("id").notNull(),
  /** The device that uploaded it; kept when the device is revoked. */
  deviceId: typeId("device")("device_id").notNull(),
  batchId: text("batch_id").notNull(),
  extension: text("extension").notNull(),
  receivedAt: dateTimeUtc("received_at").notNull(),
  kept: integer("kept").notNull(),
  dropped: integer("dropped").notNull(),
  refused: integer("refused").notNull(),
  quarantined: integer("quarantined").notNull().default(0),
  bytes: integer("bytes").notNull(),
  storageKey: text("storage_key").notNull(),
  status: text("status", { enum: ["stored", "parsed", "partial", "failed", "quarantined"] }).notNull(),
  parsedAt: dateTimeUtc("parsed_at"),
  parserVersion: integer("parser_version"),
  error: text("error"),
  attributed: boolean("attributed").notNull(),
  accountIds: text("account_ids").array().notNull().default([]),
  capturedFrom: dateTimeUtc("captured_from"),
  capturedTo: dateTimeUtc("captured_to"),
  flags: text("flags").array().notNull().default([])
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  uniqueIndex("captures_user_batch_idx").on(table.userId, table.batchId),
  index("captures_user_received_idx").on(table.userId, table.receivedAt)
])

/**
 * How each operation in a capture parsed, by the parser of `parser_version`: its responses, the items read (posts,
 * people, actions, and responses that held none), and the failures with the first one's path and why. Written again
 * whole each time the capture is parsed.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const captureOperations = tideSchema.table("capture_operations", {
  userId: userId(),
  captureId: typeId("capture")("capture_id").notNull(),
  operation: text("operation").notNull(),
  responses: integer("responses").notNull(),
  items: integer("items").notNull().default(0),
  failures: integer("failures").notNull(),
  firstFailure: text("first_failure"),
  parserVersion: integer("parser_version").notNull().default(1)
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.operation] }),
  foreignKey({ columns: [table.userId, table.captureId], foreignColumns: [captures.userId, captures.id] })
    .onDelete("cascade")
])

/** A failure as `parse_failures` keeps it: where in the response, and why (cut short; never a value's text). */
const FailureSample = Schema.Struct({ path: Schema.String, message: Schema.String })

/**
 * What a capture's responses of one operation held that the parser of `parser_version` couldn't read: how many
 * items, up to five samples of where and why, and when the first and last failing response were captured. Written
 * again whole each time the capture is parsed, so a fixed parser leaves none.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const parseFailures = tideSchema.table("parse_failures", {
  userId: userId(),
  captureId: typeId("capture")("capture_id").notNull(),
  operation: text("operation").notNull(),
  parserVersion: integer("parser_version").notNull(),
  count: integer("count").notNull(),
  samples: jsonbSchema(Schema.Array(FailureSample))("samples").notNull(),
  firstSeenAt: dateTimeUtc("first_seen_at").notNull(),
  lastSeenAt: dateTimeUtc("last_seen_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.operation] }),
  foreignKey({ columns: [table.userId, table.captureId], foreignColumns: [captures.userId, captures.id] })
    .onDelete("cascade")
])

/**
 * Each request of X's API tide doesn't read, as the extension reported it in a capture (names only, never bodies):
 * the operation, method, status, declared size, X's query id, the variables' names, the page's path and its kind
 * (`null` for a page tide doesn't read). Keyed by the capture's record, so parsing a capture again adds nothing. How an
 * operation X renamed shows up.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const unknownOperations = tideSchema.table("unknown_operations", {
  userId: userId(),
  captureId: typeId("capture")("capture_id").notNull(),
  record: integer("record").notNull(),
  operation: text("operation").notNull(),
  method: text("method").notNull(),
  status: integer("status").notNull(),
  bytes: integer("bytes"),
  queryId: text("query_id"),
  variableKeys: text("variable_keys").array().notNull(),
  pagePath: text("page_path").notNull(),
  pageKind: text("page_kind"),
  seenAt: dateTimeUtc("seen_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.record] }),
  index("unknown_operations_user_operation_idx").on(table.userId, table.operation),
  index("unknown_operations_user_seen_idx").on(table.userId, table.seenAt),
  foreignKey({ columns: [table.userId, table.captureId], foreignColumns: [captures.userId, captures.id] })
    .onDelete("cascade")
])

/**
 * Rebuilds: a user's stored captures read again by the current parser (`RebuildCaptures`), or a dry run reading a
 * sample of them in transactions it rolls back. `capture_ids` is what the selection chose, in the order they are read;
 * `done` how many are read (where a resumed rebuild carries on), `failed` how many of those failed to parse.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const rebuilds = tideSchema.table("rebuilds", {
  userId: userId(),
  id: typeId("rebuild")("id").notNull(),
  dryRun: boolean("dry_run").notNull(),
  status: text("status", { enum: ["running", "done", "failed"] }).notNull(),
  selection: jsonbSchema(RebuildSelection)("selection").notNull(),
  captureIds: text("capture_ids").array().notNull(),
  done: integer("done").notNull(),
  failed: integer("failed").notNull(),
  parserVersion: integer("parser_version").notNull(),
  report: jsonbSchema(RebuildReport)("report"),
  error: text("error"),
  startedAt: dateTimeUtc("started_at").notNull(),
  finishedAt: dateTimeUtc("finished_at")
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("rebuilds_user_started_idx").on(table.userId, table.startedAt)
])
