/**
 * Bounded process-local history for installations without a collector.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Context } from "effect"

import { record, type Selection } from "./Records.ts"

type Row = ReturnType<typeof record>

const history = <A>(capacity: number) => {
  const entries: Array<A> = []
  let next = 0

  return {
    add(value: A) {
      entries[next] = value
      next = (next + 1) % capacity
    },
    rows: () => entries.slice(next).concat(entries.slice(0, next))
  }
}

/**
 * Retain only normalized fields, never arbitrary log bodies or span attributes.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const createHistory = (capacity = 2048) => {
  const reports = history<Row>(capacity)
  const logs = history<{ row: Row; severity: number }>(capacity)
  const spans = history<{ row: Row; failed: boolean }>(capacity)

  return {
    fault(entry: Record<string, unknown>) {
      const row = record(entry)
      reports.add(row)
      logs.add({ row, severity: 17 })
    },
    faults: (from: number, to: number) =>
      reports.rows().reverse().filter((row) => row.at >= from && row.at <= to).slice(0, 100),
    log: (entry: Record<string, unknown>, severity: number) => logs.add({ row: record(entry), severity }),
    span: (entry: Record<string, unknown>, failed: boolean) => spans.add({ row: record(entry), failed }),
    read(selection: Selection, from: number, to: number) {
      const inWindow = (row: Row) => row.at >= from && row.at <= to

      if (selection.kind === "logs") {
        const minimum = selection.level ? { info: 9, warning: 13, error: 17 }[selection.level] : 0

        return logs.rows().reverse().filter(({ row, severity }) =>
          inWindow(row) && (!selection.trace || row.trace === selection.trace) &&
          (!selection.app || row.app === selection.app) && severity >= minimum
        ).slice(0, 100).map(({ row }) => row)
      }

      const rows = spans.rows().filter(({ row }) => inWindow(row)).sort((a, b) => a.row.at - b.row.at)

      if (selection.kind === "trace") {
        return rows.filter(({ row }) => row.trace === selection.id).slice(0, 500).map(({ row }) => row)
      }

      const traces = new Map<string, Row>()

      for (const { row, failed } of rows) {
        if (!row.trace || selection.app && row.app !== selection.app) continue
        if (selection.mode === "failures" && !failed) continue
        if (selection.mode === "slow" && (row.durationMs ?? 0) < 1000) continue
        if (selection.mode === "all" && row.operation === "OPTIONS unmatched") continue
        if (!traces.has(row.trace)) traces.set(row.trace, row)
      }

      return Array.from(traces.values()).reverse().slice(0, 100)
    }
  }
}

/**
 * A single logger and tracer share the same history for the lifetime of their layer.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class LocalHistory extends Context.Service<LocalHistory, ReturnType<typeof createHistory>>()(
  "@envoyos/telemetry/LocalHistory"
) {}
