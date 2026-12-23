/**
 * Command output: compact JSON for scripts with `--json`, and plain text for people otherwise.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Predicate } from "effect"

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  Predicate.isObject(value) && !Array.isArray(value)

const cell = (value: unknown) => {
  if (value === null || value === undefined) return ""
  // Predicate.isObject leaves out arrays, and nested lists must print as JSON too.
  if (typeof value === "object") return JSON.stringify(value)

  return String(value)
}

// Columns follow the order in which keys first appear, so rows with optional fields still line up.
const table = (rows: ReadonlyArray<Readonly<Record<string, unknown>>>) => {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const lines = [columns, ...rows.map((row) => columns.map((column) => cell(row[column])))]
  const widths = columns.map((_, index) => Math.max(...lines.map((line) => line[index]!.length)))

  return lines.map((line) => line.map((text, index) => text.padEnd(widths[index]!)).join("  ").trimEnd()).join("\n")
}

/**
 * Render a command result. Arrays of records become an aligned table with a header row, one record becomes
 * `key: value` lines, and anything else prints as text. With `json`, render compact JSON instead.
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const render = (value: unknown, options: { readonly json: boolean }): string => {
  if (options.json) return JSON.stringify(value)

  if (Array.isArray(value)) {
    if (value.length === 0) return "No results."
    if (value.every(isRecord)) return table(value)

    return value.map(cell).join("\n")
  }

  if (isRecord(value)) return Object.entries(value).map(([key, item]) => key + ": " + cell(item)).join("\n")

  return cell(value)
}

/**
 * Write a command result to standard output with {@link render}.
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const print = (value: unknown, options: { readonly json: boolean }) => Console.log(render(value, options))
