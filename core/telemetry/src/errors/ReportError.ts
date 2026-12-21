/**
 * Typed failures of defect reporting.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * A report could not be prepared. `Destination` means `ERROR_DSN` is not a usable Sentry DSN, `SourceMap` that a
 * browser frame's source map could not be read, and `Inspection` that a thrown value could not be inspected.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReportError extends Schema.TaggedError<ReportError>()("ReportError", {
  reason: Schema.Literals(["Destination", "SourceMap", "Inspection"])
}) {}
