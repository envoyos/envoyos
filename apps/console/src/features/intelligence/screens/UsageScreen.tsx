import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { Entry } from "../../../lib/records.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import { UsageBreakdown } from "../components/UsageBreakdown.tsx"
import { UsageChart } from "../components/UsageChart.tsx"
import { groups, UsageFilters } from "../components/UsageFilters.tsx"
import { UsageSkeleton } from "../components/UsageSkeleton.tsx"
import { dimensions, usageLabel } from "../model/spend.ts"

function breakdown(rows: ReadonlyArray<Entry>, group: string, metric: string) {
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
  return [...totals].sort(([, a], [, b]) => Number(b[metric]) - Number(a[metric])).map(([title, counts]) => ({
    title: usageLabel(key, title),
    id: title,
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
  const { result } = useQuery(
    screen.operator.list({ page: "applications", before: "", id: "", since: screen.view.since, mode: "all" })
  )
  const applications = result._tag === "Success" ? result.value.map(serviceApp) : []
  const names = new Map(applications.map(({ id, name }) => [id, name]))
  const slug = new Map(applications.map(({ id, slug }) => [id, slug]))
  const [group, setGroup] = useState("Application")
  const [recent, setRecent] = useState(false)
  const router = useRouter()
  const current = useRouterState({ select: (state) => state.location.href })
  const params = new URL(current, location.origin).searchParams
  const filters = Object.fromEntries(dimensions.map((key) => [
    key,
    key === "app" ? screen.view.app : params.get(key)
  ]))

  if (result._tag === "Initial" && screen.rows.length) return <UsageSkeleton />

  function changeFilter(key: string, value: string) {
    const url = new URL(current, location.origin)
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    router.history.push(url.pathname + url.search)
  }

  const rows = screen.rows.filter((row) => dimensions.every((key) => !filters[key] || row[key] === filters[key]))
  const decorate = (row: Entry) => {
    const app = String(row.app)
    if (!slug.has(app) || slug.get(app) === app) return row
    return { ...row, title: names.get(app), app: slug.get(app) }
  }
  return (
    <div className="grid w-full min-w-0 gap-5 p-3 pb-16 @min-[720px]:p-[22px]">
      <UsageChart
        rows={rows}
        names={names}
        dimension={dimensions.find((key) => groups[key] === group) ?? "app"}
        filters={(screen.rows.length > 0 || Object.values(filters).some(Boolean)) && (
          <UsageFilters filters={filters} rows={screen.rows} names={names} change={changeFilter} />
        )}
      >
        {({ summary, requests, metric, label, details }) => (
          <div className="grid min-w-0 gap-2">
            <div className="flex flex-wrap items-center gap-1 text-xs">
              <Button
                size="sm"
                aria-pressed={!recent}
                variant={recent ? "ghost" : "secondary"}
                onClick={() => setRecent(false)}
              >
                Breakdown
              </Button>
              <Button
                size="sm"
                aria-pressed={recent}
                variant={recent ? "secondary" : "ghost"}
                onClick={() => setRecent(true)}
              >
                Recent requests
              </Button>
              {!recent && (
                <div className="ml-auto flex items-center gap-2 text-fg-muted">
                  <span className="hidden @min-[520px]:inline">Group by</span>
                  <ViewMenu raised label="Group by" value={group} options={Object.values(groups)} change={setGroup} />
                </div>
              )}
            </div>
            {recent || details ?
              (
                <div className="-mx-3 @min-[720px]:-mx-[22px]">
                  <Collection
                    key={recent ? "recent" : group}
                    {...screen}
                    rows={(recent ? requests : breakdown(summary, group, metric)).map(decorate)}
                  />
                </div>
              ) :
              (
                <UsageBreakdown
                  key={group}
                  rows={breakdown(summary, group, metric)}
                  metric={metric}
                  label={label}
                  group={group}
                />
              )}
          </div>
        )}
      </UsageChart>
    </div>
  )
}
