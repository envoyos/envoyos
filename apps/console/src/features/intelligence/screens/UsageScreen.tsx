/**
 * AI usage over a date range: daily totals, their breakdown, the server's request summary and recent requests.
 * @stability unstable
 * @since 0.0.1
 */
import type { RequestRecord } from "@envoyos/protocol/AIBudgets"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { plainOptions, ViewMenu } from "@envoyos/ui/filter-menu"
import { useFormat } from "@envoyos/ui/format-provider"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useInstalledApps } from "../../../hooks/useInstalledApps.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"
import {
  costsAtom,
  rangeStart,
  requestLimit,
  requestsAtom,
  type UsageRange,
  usageSummaryAtom,
  utcDayAtom
} from "../atoms/usage.ts"
import { ChargeReview } from "../components/ChargeReview.tsx"
import { UsageBreakdown, type UsageShare } from "../components/UsageBreakdown.tsx"
import { type CostLine, type Metric, UsageChart } from "../components/UsageChart.tsx"
import { UsageFilters } from "../components/UsageFilters.tsx"
import { UsageSkeleton } from "../components/UsageSkeleton.tsx"
import { requestList, usageList } from "../model/listings.ts"
import { dimensionLabels, dimensions, usageLabel } from "../model/spend.ts"

type Filters = { readonly [Key in typeof dimensions[number]]?: string | null | undefined }

type Decorate = <Row extends { readonly app?: string }>(row: Row) => Row | Row & { readonly title: string | undefined }

const counted = ["tokens", "input", "output", "cached", "requests", "cost", "outstanding"] as const

const matches = (filters: Filters) => (row: { readonly [Key in typeof dimensions[number]]: string | null }) =>
  dimensions.every((key) => !filters[key] || row[key] === filters[key])

function breakdown(rows: ReadonlyArray<CostLine>, group: string, metric: Metric): Array<UsageShare> {
  const key = dimensions.find((dimension) => dimensionLabels[dimension] === group) ?? "app"
  const totals = new Map<string, Record<typeof counted[number], number>>()

  for (const row of rows) {
    const name = row[key] ?? "Unassigned"
    const item = totals.get(name) ?? { tokens: 0, input: 0, output: 0, cached: 0, requests: 0, cost: 0, outstanding: 0 }
    for (const field of counted) item[field] += row[field]
    totals.set(name, item)
  }

  return [...totals].sort(([, left], [, right]) => right[metric] - left[metric]).map(([title, counts]) => ({
    title: usageLabel(key, title),
    id: title,
    ...(key === "app" ? { app: title } : {}),
    ...counts
  }))
}

function requestRow(request: typeof RequestRecord.Type) {
  return {
    ...request,
    title: request.app,
    ...(request.finished !== null && request.state !== "reconciled" &&
      { durationMs: request.finished - request.started }),
    ...(request.cost === null && { outstanding: request.reserved }),
    tokens: (request.input ?? 0) + (request.output ?? 0)
  }
}

function Performance({ days }: { days: UsageRange }) {
  const format = useFormat()
  const today = useAtomValue(utcDayAtom)

  return (
    <QueryState
      atom={usageSummaryAtom(rangeStart(days, today))}
      name="request summary"
      pending={<SkeletonBox height={60} />}
    >
      {(summary) => (
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-fg-muted [&_dd]:text-right [&_dd]:tabular-nums [&_dd]:text-fg">
          <dt>Requests</dt>
          <dd>{format.number(summary.requests)}</dd>
          <dt>Failure rate</dt>
          <dd>{summary.failureRate === null ? "—" : format.percent(summary.failureRate)}</dd>
          <dt>P95 latency</dt>
          <dd>{summary.p95 === null ? "—" : format.duration(summary.p95)}</dd>
        </dl>
      )}
    </QueryState>
  )
}

/**
 * Filter the chart and table together, with recent requests kept separate from daily totals. The daily totals, the
 * request summary and the request list load on their own, so each section shows its own state.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageScreen() {
  const screen = useScreen()
  const { applications: apps } = useInstalledApps()

  const applications = apps._tag === "Success" ? apps.value.map(serviceApp) : []
  const names = new Map(applications.map(({ id, name }) => [id, name]))
  const slug = new Map(applications.map(({ id, slug }) => [id, slug]))

  const [days, setDays] = useState<UsageRange>(30)
  const today = useAtomValue(utcDayAtom)
  const [group, setGroup] = useState("Application")
  const [recent, setRecent] = useState(false)

  const router = useRouter()
  const current = useRouterState({ select: (state) => state.location.href })

  const params = new URL(current, location.origin).searchParams
  const filters: Filters = Object.fromEntries(dimensions.map((key) => [
    key,
    key === "app" ? screen.view.app : params.get(key)
  ]))

  function changeFilter(key: string, value: string) {
    const url = new URL(current, location.origin)

    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)

    router.history.push(url.pathname + url.search)
  }

  // Rows name their app by ID until the app list loads, then by its slug and name.
  const decorate: Decorate = (row) => {
    const app = row.app && slug.get(row.app)

    return row.app && app && app !== row.app ? { ...row, title: names.get(row.app), app } : row
  }

  return (
    <div className="grid w-full min-w-0 gap-5 p-3 pb-16 @min-[720px]:p-[22px]">
      <QueryState atom={costsAtom(rangeStart(days, today))} name="usage" pending={<UsageSkeleton />}>
        {(costs) => {
          const lines = costs.map((row) => ({ ...row, tokens: row.input + row.output }))
          const rows = lines.filter(matches(filters))

          return (
            <UsageChart
              rows={rows}
              days={days}
              changeDays={setDays}
              names={names}
              dimension={dimensions.find((key) => dimensionLabels[key] === group) ?? "app"}
              performance={<Performance days={days} />}
              filtered={Object.values(filters).some(Boolean)}
              filters={(lines.length > 0 || Object.values(filters).some(Boolean)) && (
                <UsageFilters filters={filters} rows={lines} names={names} change={changeFilter} />
              )}
            >
              {({ metric, label, details }) => (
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
                        <ViewMenu
                          raised
                          label="Group by"
                          value={group}
                          options={plainOptions(Object.values(dimensionLabels))}
                          onValueChange={setGroup}
                        />
                      </div>
                    )}
                  </div>
                  {recent
                    ? <RecentRequests days={days} filters={filters} decorate={decorate} />
                    : details
                    ? (
                      <div className="-mx-3 @min-[720px]:-mx-[22px]">
                        <Collection
                          key={group}
                          listing={usageList}
                          rows={breakdown(rows, group, metric).map(decorate)}
                        />
                      </div>
                    )
                    : (
                      <UsageBreakdown
                        key={group}
                        rows={breakdown(rows, group, metric)}
                        metric={metric}
                        label={label}
                        group={group}
                      />
                    )}
                </div>
              )}
            </UsageChart>
          )
        }}
      </QueryState>
      <QueryState atom={requestsAtom} name="requests" pending={null}>
        {(requests) => <ChargeReview requests={requests} />}
      </QueryState>
    </div>
  )
}

function RecentRequests({ days, filters, decorate }: {
  days: UsageRange
  filters: Filters
  decorate: Decorate
}) {
  return (
    <QueryState atom={requestsAtom} name="recent requests" pending={<CollectionSkeleton />}>
      {(requests) => {
        const start = rangeStart(days)
        const rows = requests.filter((row) => row.started >= start).filter(matches(filters))

        return (
          <>
            {requests.length >= requestLimit && (
              <p className="text-xs text-fg-muted">
                Showing the newest {requestLimit} requests. The totals above count every request in the range.
              </p>
            )}
            <div className="-mx-3 @min-[720px]:-mx-[22px]">
              <Collection key="recent" listing={requestList} rows={rows.map(requestRow).map(decorate)} />
            </div>
          </>
        )
      }}
    </QueryState>
  )
}
