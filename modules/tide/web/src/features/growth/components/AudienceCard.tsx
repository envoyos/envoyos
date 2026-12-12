import { Audience } from "@envoyos/tide-domain/results/Results"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { RankedBars } from "@envoyos/tide-ui/tide/charts/ranked-bars"
import { WeekHeatmap } from "@envoyos/tide-ui/tide/charts/week-heatmap"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { GlobeIcon } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { ChoiceSelect } from "../../../components/ChoiceSelect.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { METRICS } from "../model/activity.ts"
import { type AudienceDimension, dimensionsOf, sharesOf } from "../model/audience.ts"

const choices = {
  Displayed: METRICS.Displayed,
  Fav: METRICS.Fav,
  Reply: METRICS.Reply,
  Retweet: METRICS.Retweet,
  Follow: METRICS.Follow,
  Bookmark: METRICS.Bookmark,
  Share: METRICS.Share,
  ProfilePic: "Profile clicks"
}
const ICON = <GlobeIcon />
const PERCENT = new Intl.NumberFormat("en", { maximumFractionDigits: 1 })
const formatPercent = (value: number) => `${PERCENT.format(value)}%`

// The shape the skeleton is measured from.
const SAMPLE = new Audience({
  timeZone: "UTC",
  heatmap: [],
  bestTimes: [],
  breakdown: [
    ["country", 5],
    ["age", 5],
    ["gender", 3],
    ["network", 2],
    ["app", 3]
  ].flatMap(([dimension, rows]) =>
    Array.from({ length: rows as number }, (_, index) => ({
      dimension: dimension as string,
      value: `A ${dimension} ${index}`,
      count: 400 - index * 80
    }))
  )
})

function Breakdown({
  audience,
  dimension,
  label
}: {
  readonly audience: Audience
  readonly dimension: AudienceDimension
  readonly label: string
}) {
  const rows = useMemo(
    () => sharesOf(audience, dimension).map((share) => ({ key: share.key, label: share.label, value: share.percent })),
    [audience, dimension]
  )
  return <RankedBars label={`Your audience by ${label.toLowerCase()}`} format={formatPercent} rows={rows} />
}

function Body({ audience }: { readonly audience: Audience }) {
  const dimensions = dimensionsOf(audience)
  if (dimensions.length === 0) {
    return (
      <CardEmpty
        icon={ICON}
        title="No audience breakdown yet"
        description="Open your audience on X's analytics with the extension on."
      />
    )
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-6 sm:grid-cols-2">
      {dimensions.map(([dimension, label]) => (
        dimension === "app" ?
          (
            <details key={dimension} className="sm:col-span-2 border-t border-divider pt-3">
              <summary className="cursor-pointer text-sm font-medium">Client apps</summary>
              <p className="mb-3 mt-1 text-[13px] text-fg-muted">
                X reports app IDs here. Device names are unavailable.
              </p>
              <Breakdown audience={audience} dimension={dimension} label={label} />
            </details>
          ) :
          (
            <section key={dimension} aria-label={label} className="flex min-w-0 flex-col gap-3">
              <h3 className="text-[12px] leading-4 font-semibold tracking-[0.06em] text-fg-subtle uppercase">
                {label}
              </h3>
              <Breakdown audience={audience} dimension={dimension} label={label} />
            </section>
          )
      ))}
    </div>
  )
}

/** Who the account's audience is over 28 days: where they are, their age, gender, network and app, side by side. */
export function AudienceCard({
  audience,
  onRetry
}: {
  readonly audience: AsyncResult.AsyncResult<Audience, unknown>
  readonly onRetry: () => void
}) {
  const data = AsyncResult.isSuccess(audience) ? audience.value : undefined
  const [metric, setMetric] = useState("Displayed")
  const available = useMemo(
    () =>
      Object.entries(choices).filter(([key]) =>
        key === "Displayed" ? data?.breakdown.length : data?.byMetric?.some((row) => row.metric === key)
      ),
    [data]
  )
  const selected = available.find(([key]) => key === metric)?.[0] ?? available[0]?.[0] ?? "Displayed"
  const shown = useMemo(
    () =>
      !data || selected === "Displayed"
        ? data
        : new Audience({ ...data, breakdown: (data.byMetric ?? []).filter((row) => row.metric === selected) }),
    [data, selected]
  )
  const picker = useMemo(
    () =>
      available.length > 1 && (
        <ChoiceSelect label="Audience metric" value={selected} choices={available} onChange={setMetric} />
      ),
    [available, selected]
  )
  const render = useCallback((shown: Audience) => <Body audience={shown} />, [])
  return (
    <div className="grid min-w-0 gap-5">
      <DataCard
        title="Audience breakdown"
        line="Last 28 days"
        action={picker}
      >
        {AsyncResult.isFailure(audience) ?
          <LoadProblem onRetry={onRetry}>Couldn't load your audience.</LoadProblem> :
          <Skeleton data={shown} sample={SAMPLE} label="Loading your audience">{render}</Skeleton>}
      </DataCard>
      {data && data.heatmap.length > 0 && (
        <DataCard title="Active times" line={`Likes by hour over 28 days in ${data.timeZone}`}>
          <WeekHeatmap slots={data.heatmap} best={data.bestTimes} label="Likes by hour" />
        </DataCard>
      )}
    </div>
  )
}
