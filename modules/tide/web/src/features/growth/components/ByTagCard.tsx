import { ByTag, type TagDimension } from "@envoyos/tide-domain/results/ByTag"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LiftBars } from "@envoyos/tide-ui/tide/charts/lift-bars"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { TagsIcon } from "lucide-react"
import { useCallback, useId, useMemo, useState } from "react"
import { CardEmpty } from "../../../components/CardEmpty.tsx"
import { DataCard } from "../../../components/DataCard.tsx"
import { appName } from "../../../lib/identity.ts"
import { DIMENSIONS, tagRowsOf } from "../model/byTag.ts"

const ICON = <TagsIcon />

// The shape the skeleton is measured from: two dimensions of four groups.
const SAMPLE = new ByTag({
  overall: { posts: 30, tagged: 30, medianImpressions: 2_400, medianEngagements: 40 },
  stats: (["format", "length"] as const).flatMap((dimension) =>
    ["a", "b", "c", "d"].map((value, index) => ({
      dimension,
      value,
      posts: 6,
      tooFew: false,
      medianRelativeImpressions: 0.6 + index * 0.4,
      medianRelativeEngagement: 1,
      followsPerThousand: 1,
      shareAboveMedian: 0.5
    }))
  )
})

function Dimension({ byTag, dimension, label, engagement }: {
  readonly byTag: ByTag
  readonly engagement: boolean
  readonly dimension: TagDimension
  readonly label: string
}) {
  const id = useId()
  const { rows, hidden } = tagRowsOf(byTag, dimension, engagement)
  if (rows.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-1.5">
      <h3 id={id} className="text-[13px] leading-[18px] font-semibold text-fg-muted">{label}</h3>
      <LiftBars
        rows={rows}
        label={`${engagement ? "Engagements" : "Impressions"} by ${label.toLowerCase()} against your median`}
        className="-mx-2"
      />
      {hidden === 0 ? null : (
        <p className="text-[12px] leading-4 text-fg-subtle">
          {hidden} more with too few posts to say
        </p>
      )}
    </section>
  )
}

function Body(
  { byTag, days, engagement }: { readonly engagement: boolean; readonly byTag: ByTag; readonly days: string }
) {
  if (byTag.overall.posts === 0) {
    return <CardEmpty icon={ICON} title={`No posts in the last ${days} days`} />
  }
  const metric = engagement ? "medianRelativeEngagement" : "medianRelativeImpressions"
  if (byTag.stats.length > 0 && byTag.stats.every((stat) => !stat.tooFew && stat[metric] === null)) {
    return (
      <p className="text-sm text-fg-muted">
        There’s no comparison yet. The median for this metric is zero or unavailable. Try another metric or a longer
        period.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      {byTag.overall.tagged === 0 ?
        (
          <p className="text-[13px] leading-[18px] text-fg-muted">
            Formats, openings and topics appear after {appName} tags your posts overnight.
          </p>
        ) :
        null}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
        {DIMENSIONS.map(([dimension, label]) => (
          <Dimension engagement={engagement} key={dimension} byTag={byTag} dimension={dimension} label={label} />
        ))}
      </div>
    </div>
  )
}

/**
 * What works for the account by tag: for each dimension (format, how a post opens, topic, length, repurposed), each
 * group's median impressions against the account's, best first. Groups under three posts are greyed as too few.
 */
export function ByTagCard({ byTag, days, onRetry }: {
  readonly byTag: AsyncResult.AsyncResult<ByTag, unknown>
  readonly days: string
  readonly onRetry: () => void
}) {
  const data = AsyncResult.isSuccess(byTag) ? byTag.value : undefined
  const [engagement, setEngagement] = useState(false)
  const change = useCallback((value: string | null) => {
    if (value !== null) setEngagement(value === "engagement")
  }, [])
  const picker = useMemo(
    () => (
      <SegmentedControl
        size="sm"
        aria-label="Compare by"
        value={engagement ? "engagement" : "impressions"}
        onValueChange={change}
      >
        <SegmentedControlItem value="impressions">Impressions</SegmentedControlItem>
        <SegmentedControlItem value="engagement">Engagements</SegmentedControlItem>
      </SegmentedControl>
    ),
    [change, engagement]
  )
  const render = useCallback((shown: ByTag) => <Body byTag={shown} days={days} engagement={engagement} />, [
    days,
    engagement
  ])
  return (
    <DataCard
      title="Post performance"
      line={`Compared with your median for each post type over ${days} days`}
      action={picker}
    >
      {AsyncResult.isFailure(byTag) ?
        <LoadProblem onRetry={onRetry}>Couldn't load what works.</LoadProblem> :
        <Skeleton data={data} sample={SAMPLE} label="Loading what works">{render}</Skeleton>}
    </DataCard>
  )
}
