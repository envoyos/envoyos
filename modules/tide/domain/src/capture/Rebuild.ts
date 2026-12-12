/**
 * Rebuilds: a user's stored captures read again by the current parser after a fix, so every table read from them
 * catches up; or first a dry run on a sample, saying what would change without writing.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { RebuildId } from "../Ids.ts"

/**
 * A capture's parse status: `stored` until parsed, then `parsed`, `partial` (some items failed or some records
 * couldn't be read), `failed` (parsing stopped) or `quarantined` (no record could be read).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const CaptureStatus = Schema.Literals(["stored", "parsed", "partial", "failed", "quarantined"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CaptureStatus = typeof CaptureStatus.Type

/**
 * Which captures a rebuild reads: received from `from` (inclusive) to `to` (exclusive), last read by a parser older
 * than `belowVersion`, in one of `statuses`; each `null` (or empty) for any. All of a user's captures when nothing is
 * set.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const RebuildSelection = Schema.Struct({
  from: Schema.NullOr(Schema.DateTimeUtc),
  to: Schema.NullOr(Schema.DateTimeUtc),
  belowVersion: Schema.NullOr(Schema.Int),
  statuses: Schema.Array(CaptureStatus)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RebuildSelection = typeof RebuildSelection.Type

/**
 * Rows a table would gain, and of those it had, how many would change.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const RowChanges = Schema.Struct({ added: Schema.Int, changed: Schema.Int })

/**
 * What a dry run found on its sample: the captures read, the items that failed before and would fail now, and per
 * table the rows added and changed (posts and people by their content; other tables by count).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const RebuildReport = Schema.Struct({
  sampled: Schema.Int,
  failuresBefore: Schema.Int,
  failuresAfter: Schema.Int,
  tables: Schema.Record(Schema.String, RowChanges)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RebuildReport = typeof RebuildReport.Type

/**
 * A rebuild as Settings shows it: real or a dry run, what it selected, how far it got, the parser version it reads
 * with, and how it ended (a dry run's report).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Rebuild extends Schema.Class<Rebuild>("@envoyos/tide-domain/capture/Rebuild/Rebuild")({
  id: RebuildId,
  dryRun: Schema.Boolean,
  status: Schema.Literals(["running", "done", "failed"]),
  selection: RebuildSelection,
  total: Schema.Int,
  done: Schema.Int,
  failed: Schema.Int,
  parserVersion: Schema.Int,
  report: Schema.NullOr(RebuildReport),
  error: Schema.NullOr(Schema.String),
  startedAt: Schema.DateTimeUtc,
  finishedAt: Schema.NullOr(Schema.DateTimeUtc)
}) {}
