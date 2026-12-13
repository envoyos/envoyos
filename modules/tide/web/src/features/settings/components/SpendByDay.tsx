import type { SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/tide-ui/table"
import { StackedColumns, type StackedSeries } from "@envoyos/tide-ui/tide/charts/stacked-columns"
import { useMemo } from "react"
import { useNow } from "../../../hooks/useNow.ts"
import { dollars, spendByDay, spendByRole } from "../model/ai.ts"

const DAYS = 30
const SERIES: ReadonlyArray<StackedSeries> = [
  { slot: 1, label: "Drafting" },
  { slot: 2, label: "Classification" },
  { slot: 3, label: "Other" }
]
const LABEL = new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
const TICK = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" })
const CALLS = new Intl.NumberFormat("en")

/** The last 30 days of spend as a column a day, split by role, then each role's calls and cost over them. */
export function SpendByDay({ rows }: { readonly rows: ReadonlyArray<SpendRow> }) {
  const now = useNow(60_000)
  const today = new Date(now).toISOString().slice(0, 10)
  const columns = useMemo(() =>
    spendByDay(rows, DAYS, Date.parse(today)).map(({ day, parts }) => {
      const date = new Date(`${day}T00:00:00Z`)
      return { key: day, label: LABEL.format(date), tick: TICK.format(date), parts }
    }), [rows, today])
  const roles = useMemo(() => spendByRole(rows), [rows])

  if (rows.length === 0) {
    return <p className="py-5 text-[14px] text-fg-muted">Nothing spent in the last 30 days.</p>
  }
  return (
    <div className="flex flex-col gap-5 py-4">
      <StackedColumns columns={columns} series={SERIES} label="Spend by day, the last 30 days" format={dollars} />
      <Table className="text-[14px]">
        <TableHeader>
          <TableRow>
            <TableHead>Role</TableHead>
            <TableHead numeric>Calls</TableHead>
            <TableHead numeric>Cost</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roles.map((row) => (
            <TableRow key={row.role}>
              <TableCell>{row.role}</TableCell>
              <TableCell numeric>{CALLS.format(row.calls)}</TableCell>
              <TableCell numeric>{dollars(row.costMicros)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
