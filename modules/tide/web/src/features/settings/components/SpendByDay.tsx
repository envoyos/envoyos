import type { SpendRow } from "@envoyos/tide-domain/api/ModelsApi"
import { JOBS, type JobTier } from "@envoyos/tide-domain/models/Jobs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/tide-ui/table"
import type { SeriesSlot } from "@envoyos/tide-ui/tide/charts/share-bar"
import { StackedColumns, type StackedSeries } from "@envoyos/tide-ui/tide/charts/stacked-columns"
import { useMemo } from "react"
import { useNow } from "../../../hooks/useNow.ts"
import { dollars, spendByDay, spendByJob, TIERS } from "../model/ai.ts"

const DAYS = 30
// Owner-facing jobs take the first chart colour, what can wait the last.
const SLOT: Readonly<Record<JobTier, SeriesSlot>> = { 3: 1, 2: 2, 1: 3 }
const SERIES: ReadonlyArray<StackedSeries> = TIERS.map(({ tier, title }) => ({ slot: SLOT[tier], label: title }))
const LABEL = new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
const TICK = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" })
const CALLS = new Intl.NumberFormat("en")

/** The last 30 days of spend as a column a day, split by tier, then each job's calls and cost over them. */
export function SpendByDay({ rows }: { readonly rows: ReadonlyArray<SpendRow> }) {
  const now = useNow(60_000)
  const today = new Date(now).toISOString().slice(0, 10)
  const columns = useMemo(() =>
    spendByDay(rows, DAYS, Date.parse(today)).map(({ day, byTier }) => {
      const date = new Date(`${day}T00:00:00Z`)
      const parts = { [SLOT[3]]: byTier[3], [SLOT[2]]: byTier[2], [SLOT[1]]: byTier[1] }
      return { key: day, label: LABEL.format(date), tick: TICK.format(date), parts }
    }), [rows, today])
  const jobs = useMemo(() => spendByJob(rows), [rows])

  if (rows.length === 0) {
    return <p className="py-5 text-[14px] text-fg-muted">Nothing spent in the last 30 days.</p>
  }
  return (
    <div className="flex flex-col gap-5 py-4">
      <StackedColumns columns={columns} series={SERIES} label="Spend by day, the last 30 days" format={dollars} />
      <Table className="text-[14px]">
        <TableHeader>
          <TableRow>
            <TableHead>Job</TableHead>
            <TableHead numeric>Calls</TableHead>
            <TableHead numeric>Cost</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {jobs.map((job) => (
            <TableRow key={job.job}>
              <TableCell>{JOBS[job.job].label}</TableCell>
              <TableCell numeric>{CALLS.format(job.calls)}</TableCell>
              <TableCell numeric>{dollars(job.costMicros)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
