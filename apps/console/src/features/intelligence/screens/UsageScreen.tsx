import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { serviceApp } from "../../../lib/serviceApp.ts"
import { ChargeReview } from "../components/ChargeReview.tsx"
import { UsageChart } from "../components/UsageChart.tsx"
import { dimensions } from "../model/spend.ts"

const groups = { app: "Application", role: "Role", provider: "Provider", model: "Model", agent: "Agent" }

function breakdown(rows: ReadonlyArray<Entry>, group: string) {
  const key = dimensions.find((key) => groups[key] === group) ?? "app"
  const totals = new Map<string, Record<string, number>>()
  for (const row of rows) {
    const name = String(row[key] ?? "Unassigned")
    const item = totals.get(name) ?? {}
    for (const field of ["tokens", "input", "output", "cached", "requests", "cost", "outstanding"]) {
      item[field] = (item[field] ?? 0) + Number(row[field] ?? 0)
    }
    totals.set(name, item)
  }
  return [...totals].sort(([, a], [, b]) => Number(b.cost) - Number(a.cost)).map(([title, counts]) => ({
    title,
    ...(key === "app" ? { app: title } : {}),
    ...counts
  }))
}

/**
 * Filter the chart and table together, with recent requests kept separate from daily totals.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageScreen() {
  const screen = useScreen()
  const { result } = useQuery(screen.operator.list({ ...screen.view, page: "applications", before: "", id: "" }))
  const applications = result._tag === "Success" ? result.value.map(serviceApp) : []
  const names = new Map(applications.map(({ id, name }) => [id, name]))
  const slug = new Map(applications.map(({ id, slug }) => [id, slug]))
  const [group, setGroup] = useState("Application")
  const [recent, setRecent] = useState(false)
  const [filters, setFilters] = useState<Record<string, string>>(screen.view.app ? { app: screen.view.app } : {})
  const rows = screen.rows.filter((row) => dimensions.every((key) => !filters[key] || row[key] === filters[key]))
  const decorate = (row: Entry) => {
    const app = String(row.app)
    if (!slug.has(app) || slug.get(app) === app) return row
    return { ...row, title: names.get(app), app: slug.get(app) }
  }
  return (
    <div className="grid min-w-0 gap-3 pt-3">
      <div className="mx-3 @min-[720px]:mx-[22px] flex flex-wrap gap-2 text-xs">
        {dimensions.map((key) => {
          const all = "All " + groups[key].toLowerCase() + "s"
          const options = [...new Set(screen.rows.flatMap((row) => typeof row[key] === "string" ? [row[key]] : []))]
          return (
            <ViewMenu
              key={key}
              raised
              label={groups[key]}
              renderValue={(_, value) => key === "app" ? names.get(value) ?? value : value}
              value={filters[key] || all}
              options={[all, ...options]}
              change={(v) => setFilters({ ...filters, [key]: v === all ? "" : v })}
            />
          )
        })}
      </div>
      <div className="mx-3 @min-[720px]:mx-[22px] min-w-0">
        <UsageChart rows={rows} names={names} dimension={dimensions.find((key) => groups[key] === group) ?? "app"}>
          {(summary, requests) => (
            <>
              <ChargeReview requests={requests} />
              <div className="mt-3 flex flex-wrap items-center gap-1 text-xs">
                <Button size="sm" variant={recent ? "ghost" : "secondary"} onClick={() => setRecent(false)}>
                  Totals
                </Button>
                <Button size="sm" variant={recent ? "secondary" : "ghost"} onClick={() => setRecent(true)}>
                  Recent requests
                </Button>
                {!recent && (
                  <div className="ml-auto flex items-center gap-2 text-fg-muted">
                    Group by
                    <ViewMenu raised label="Group by" value={group} options={Object.values(groups)} change={setGroup} />
                  </div>
                )}
              </div>
              <div className="-mx-3 @min-[720px]:-mx-[22px]">
                <Collection
                  key={recent ? "recent" : group}
                  {...screen}
                  rows={(recent ? requests : breakdown(summary, group)).map(decorate)}
                />
              </div>
            </>
          )}
        </UsageChart>
      </div>
    </div>
  )
}
