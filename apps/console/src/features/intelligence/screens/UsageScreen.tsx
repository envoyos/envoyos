/**
 * What AI costs: this month, day by day, and for each app and model.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, appName } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Disclosure } from "@envoyos/ui/collapsible"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { IllustrationAnalytics } from "@envoyos/ui/illustrations/workspace"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { useRouter, useRouterState } from "@tanstack/react-router"
import { AsyncResult } from "effect/reactivity"
import { use, useState } from "react"

import { EmptyState } from "../../../components/EmptyState.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { agentsAtom } from "../atoms/agents.ts"
import { costsAtom, rangeStart, requestsAtom, usageFrom, utcDayAtom } from "../atoms/usage.ts"
import { ChargeReview } from "../components/ChargeReview.tsx"
import { MonthSpend } from "../components/MonthSpend.tsx"
import { RecentRequests } from "../components/RecentRequests.tsx"
import { UsageBreakdown } from "../components/UsageBreakdown.tsx"
import { UsageChart, type UsageView } from "../components/UsageChart.tsx"
import { UsageDetails } from "../components/UsageDetails.tsx"
import { UsageFilters } from "../components/UsageFilters.tsx"
import { UsageSkeleton } from "../components/UsageSkeleton.tsx"
import { dimensionLabels, dimensions, usageLabel } from "../model/spend.ts"
import { type Dimension, matchesUsage, type UsageFilter } from "../model/usage.ts"

// The second list groups by anything but the app, which has its own list.
const groups = dimensions.filter((key) => key !== "app").map((key) => ({
  value: key,
  label: "By " + dimensionLabels[key].toLowerCase()
}))

/**
 * Lead with the month's spend, then the days, the apps and the models. One set of filters narrows all of them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageScreen() {
  const screen = useScreen()
  const router = useRouter()
  const current = useRouterState({ select: (state) => state.location.href })
  const identities = use(AppIdentities)
  const agents = useAtomValue(agentsAtom)
  const today = useAtomValue(utcDayAtom)

  const [view, setView] = useState<UsageView>({ metric: "cost", split: undefined, days: 30 })
  const [group, setGroup] = useState<Dimension>("model")
  const [listing, setListing] = useState("overview")

  const params = new URL(current, location.origin).searchParams
  // A link can name the app by its slug, and usage names it by its ID.
  const app = screen.view.app
  const appId = [...identities].find(([id, item]) => item.slug === app && id !== app)?.[0] ?? app
  const filters: UsageFilter = Object.fromEntries(
    dimensions.map((key) => [key, key === "app" ? appId : params.get(key)])
  )
  const filtered = Object.values(filters).some(Boolean)

  function changeFilter(key: string, value: string) {
    const url = new URL(current, location.origin)

    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)

    router.history.push(url.pathname + url.search)
  }

  // Rows name apps and agents by ID. Their names load separately.
  const agentNames = new Map(
    AsyncResult.isSuccess(agents) ? agents.value.map((agent) => [String(agent.id), agent.name]) : []
  )
  function nameOf(dimension: Dimension, id: string) {
    if (!id) return "No " + dimensionLabels[dimension].toLowerCase()
    if (dimension === "app") return identities.get(id)?.name ?? appName(id)
    if (dimension === "agent") return agentNames.get(id) ?? id

    return usageLabel(dimension, id)
  }

  return (
    <QueryState atom={costsAtom(usageFrom(view.days, today))} name="usage" pending={<UsageSkeleton />}>
      {(costs) => {
        const lines = costs.map((row) => ({ ...row, tokens: row.input + row.output }))
        const matching = lines.filter(matchesUsage(filters))
        const rows = matching.filter((row) => row.day >= rangeStart(view.days, today))

        if (!lines.length && !filtered) {
          return (
            <EmptyState
              illustration={<IllustrationAnalytics />}
              title="No AI spend yet"
              body="Costs show up here after an app first uses AI."
              action={{ label: "Add a provider", href: screen.href("providers") }}
            />
          )
        }

        return (
          <div className="grid w-full min-w-0 gap-3 px-3 pt-3 pb-16 @min-[720px]:px-[22px]">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                size="sm"
                className="mr-auto"
                aria-label="View"
                value={listing}
                onValueChange={(value) => setListing(String(value))}
              >
                <SegmentedControlItem value="overview">Overview</SegmentedControlItem>
                <SegmentedControlItem value="requests">Requests</SegmentedControlItem>
              </SegmentedControl>
              <UsageFilters filters={filters} rows={lines} nameOf={nameOf} change={changeFilter} />
            </div>
            {listing === "requests" ? <RecentRequests filters={filters} nameOf={nameOf} /> : (
              <>
                <MonthSpend rows={matching} filters={filters} />
                <QueryState atom={requestsAtom} name="requests" pending={null}>
                  {(requests) => <ChargeReview requests={requests} />}
                </QueryState>
                <UsageChart rows={rows} view={view} change={setView} nameOf={nameOf} />
                {rows.length > 0 && (
                  <>
                    <div className="grid min-w-0 gap-3 @min-[720px]:grid-cols-2">
                      <UsageBreakdown rows={rows} dimension="app" metric={view.metric} nameOf={nameOf} />
                      <UsageBreakdown
                        key={group}
                        rows={rows}
                        dimension={group}
                        metric={view.metric}
                        nameOf={nameOf}
                        control={
                          <ViewMenu
                            raised
                            label="Group"
                            value={group}
                            options={groups}
                            onValueChange={(value) => setGroup(dimensions.find((key) => key === value) ?? "model")}
                          />
                        }
                      />
                    </div>
                    <Disclosure label="More details" className="mt-2">
                      <UsageDetails rows={rows} days={view.days} dimension={group} nameOf={nameOf} />
                    </Disclosure>
                  </>
                )}
              </>
            )}
          </div>
        )
      }}
    </QueryState>
  )
}
