/**
 * How the log and trace lists show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationTraces } from "@envoyos/ui/illustrations/operations"
import { IllustrationLogs } from "@envoyos/ui/illustrations/workspace"

import { standardColumns } from "../../../components/columns.tsx"
import { type Listing, opens } from "../../../lib/listing.ts"
import type { SignalRow } from "./signal.ts"

type Row = typeof SignalRow.Type

/**
 * The log list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const logList: Listing<Row> = {
  columns: standardColumns<Row>([
    "status",
    "app",
    "provider",
    "service",
    "operation",
    "source",
    "at",
    "durationMs",
    "trace"
  ]),
  link: opens("logs"),
  // Search filters the loaded page, and Core reads at most 100 rows a window.
  placeholder: "Search the newest 100 entries",
  empty: {
    artwork: IllustrationLogs,
    title: "No logs in this time range",
    guidance: "Try a longer time range or choose another app."
  }
}

/**
 * Traces and the spans of one trace. A row opens its trace.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const traceList: Listing<Row> = {
  columns: standardColumns<Row>([
    "status",
    "app",
    "provider",
    "service",
    "operation",
    "source",
    "at",
    "durationMs",
    "trace"
  ]),
  link: (row, href) => typeof row.trace === "string" ? href("traces", row.trace) : undefined,
  empty: {
    artwork: IllustrationTraces,
    title: "No traces in this time range",
    guidance: "Try a longer time range or choose another app."
  }
}

/**
 * The trace search. Search filters the loaded page, and Core reads at most 100 traces a window.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const traceSearchList: Listing<Row> = { ...traceList, placeholder: "Search the newest 100 traces" }
