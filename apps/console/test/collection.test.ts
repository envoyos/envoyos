/** Collection columns, filters and ordering. */
import { assert, describe, it } from "@effect/vitest"

import { type Column, describe as describeColumns, matchesRules, orderRows } from "../src/lib/collection.ts"

interface Service {
  readonly name: string
  readonly status: string
  readonly health: string
}

const rows: ReadonlyArray<Service> = [
  { name: "api", status: "running", health: "degraded" },
  { name: "worker", status: "running", health: "healthy" },
  { name: "cron", status: "stopped", health: "healthy" }
]

// Two columns share a label, so menus and saved filters must tell them apart by ID.
const columns: ReadonlyArray<Column<Service>> = [
  { id: "status", label: "Status", value: (row) => row.status },
  { id: "health", label: "Status", value: (row) => row.health }
]

describe("collection columns", () => {
  it("describes each column by its own values", () => {
    const facts = describeColumns(rows, columns)
    assert.deepStrictEqual(facts.map(({ id, options }) => [id, options]), [
      ["status", ["running", "stopped"]],
      ["health", ["degraded", "healthy"]]
    ])
  })

  it("filters by the column the rule names", () => {
    const facts = describeColumns(rows, columns)
    const conditions = { any: false, rules: [{ field: "health", exclude: false, values: ["healthy"] }] }
    const matches = rows.filter((row) => matchesRules(row, conditions, facts, new Date()))
    assert.deepStrictEqual(matches.map(({ name }) => name), ["worker", "cron"])
  })

  it("orders by a column and keeps rows without a value last", () => {
    const ordered = orderRows([...rows, { name: "idle", status: "", health: "" }], (row) => row.status, true)
    assert.deepStrictEqual(ordered.map(({ name }) => name), ["cron", "api", "worker", "idle"])
  })
})
