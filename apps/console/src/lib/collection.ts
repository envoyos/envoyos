/**
 * Typed list columns and the local filtering, grouping and ordering over them.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import type { ReactNode } from "react"
import { display } from "./displayValue.ts"

export const ruleSet = Schema.Struct({
  any: Schema.Boolean,
  rules: Schema.Array(
    Schema.Struct({ field: Schema.String, exclude: Schema.Boolean, values: Schema.Array(Schema.String) })
  )
})
export type Conditions = typeof ruleSet.Type
export type Rule = Conditions["rules"][number]
export const empty: Conditions = { any: false, rules: [] }

/**
 * One property of a list row. Display options, saved filters and groups key by `id`, so two columns may share a
 * label.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Column<Row> {
  readonly id: string
  readonly label: string
  /** The value filters, groups and the default sort compare. `""` means the row has none. */
  readonly value: (row: Row) => string | number
  /** The cell. Without it, the cell shows the caption as a filter value. */
  readonly render?: ((row: Row, caption: string) => ReactNode) | undefined
  /** The caption of a present value. Defaults to `display(id, value)`. */
  readonly format?: ((value: string | number) => string) | undefined
  /** The sort key, when it differs from `value`. */
  readonly sort?: ((row: Row) => string | number) | undefined
  /** `false` keeps the column out of grouping, as for IDs and durations. */
  readonly group?: false | undefined
}

/**
 * What the current rows say about a column, which the filter and display menus read.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Facts {
  readonly id: string
  readonly label: string
  /** The values are timestamps, so the column filters by period and drives the timeline. */
  readonly date: boolean
  readonly options: ReadonlyArray<string>
  readonly groupable: boolean
}

/**
 * A column with its facts for the current rows.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ColumnFacts<Row> extends Column<Row>, Facts {}

const timestamp = (value: string | number) => typeof value === "number" && value > 1e11 && value < 8.64e15

/**
 * The columns with a value in at least one row, with their options. The `text` column only filters, so it has none.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function describe<Row>(
  rows: ReadonlyArray<Row>,
  columns: ReadonlyArray<Column<Row>>
): Array<ColumnFacts<Row>> {
  return columns.flatMap((column) => {
    const values = rows.map(column.value).filter((value) => value !== "")
    if (!values.length) return []
    const date = values.some(timestamp)
    const options = column.id === "text" ? [] : [...new Set(values.map(String))]
    return [{
      ...column,
      date,
      options,
      groupable: !date && column.group !== false && column.id !== "text" && options.length <= 30
    }]
  })
}

export const periods = [
  "Today",
  "Yesterday",
  "Past 3 days",
  "Past week",
  "Past month",
  "Past 3 months",
  "Past 6 months",
  "Past year"
]
/** @stability unstable */
export function within(value: number, period: string, now: Date) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  if (period === "Yesterday") {
    end.setDate(end.getDate() - 1)
    start.setDate(start.getDate() - 1)
  } else if (period === "Past 3 days") start.setDate(start.getDate() - 2)
  else if (period === "Past week") start.setDate(start.getDate() - 6)
  else if (period.includes("month") || period === "Past year") {
    const day = start.getDate()
    start.setMonth(start.getMonth() - (period === "Past year" ? 12 : parseInt(period.split(" ")[1]!, 10) || 1), 1)
    const last = new Date(start.getFullYear(), start.getMonth() + 1, 0)
    start.setDate(Math.min(day, last.getDate()))
  } else if (period !== "Today") {
    const [from, to] = period.split("/")
    return (!from || value >= new Date(from + "T00:00:00").getTime()) &&
      (!to || value <= new Date(to + "T23:59:59.999").getTime())
  }
  return value >= start.getTime() && value < end.getTime()
}

/** @stability unstable */
export function matchesRules<Row>(
  row: Row,
  conditions: Conditions,
  columns: ReadonlyArray<ColumnFacts<Row>>,
  now: Date
) {
  const match = (rule: Rule) => {
    const column = columns.find((item) => item.id === rule.field)
    const value = column ? column.value(row) : ""
    if (rule.field === "text") {
      return rule.exclude !== rule.values.some((item) => String(value).toLowerCase().includes(item.toLowerCase()))
    }
    return rule.exclude !==
      rule.values.some((item) =>
        column?.date ? typeof value === "number" && within(value, item, now) : String(value) === item
      )
  }
  return !conditions.rules.length || (conditions.any ? conditions.rules.some(match) : conditions.rules.every(match))
}

/** @stability unstable */
export function orderRows<Row>(
  rows: Array<Row>,
  key: ((row: Row) => string | number) | undefined,
  descending: boolean
) {
  if (!key) return rows
  return rows.sort((left, right) => {
    const a = key(left), b = key(right)
    if (a === "" || b === "") return Number(a === "") - Number(b === "")
    return (descending ? -1 : 1) *
      (typeof a === "number" && typeof b === "number"
        ? a - b
        : String(a).localeCompare(String(b), undefined, { numeric: true }))
  })
}

/** @stability unstable */
export function caption<Row>(row: Row, column: Column<Row>) {
  const value = column.value(row)
  if (value === "") return "—"
  return column.format ? column.format(value) : display(column.id, value)
}

/** @stability unstable */
export function bytes(value: number) {
  const unit = value >= 1e9 ? 3 : value >= 1e6 ? 2 : value >= 1000 ? 1 : 0

  return (value / 1000 ** unit).toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " +
    ["B", "KB", "MB", "GB"][unit]
}
