import type { MetricSnapshot } from "@envoyos/tide-domain/library/PostCard"
import { TimeChart, type TimeRange } from "@envoyos/tide-ui/tide/charts/time-chart"
import { useMemo } from "react"
import { metricSeries } from "../model/metrics.ts"

const EMPTY = { title: "Seen once so far", line: "Revisit this post on X to track changes." } as const

/** A post's counts each time tide saw it: one count at a time, picked in the toggle. */
export function PostMetricsChart({
  snapshots,
  timeZone
}: {
  readonly snapshots: ReadonlyArray<MetricSnapshot>
  readonly timeZone: string
}) {
  const ranges = useMemo(
    (): ReadonlyArray<TimeRange> =>
      metricSeries(snapshots, timeZone).map((series) => ({
        id: series.label,
        description: `${series.label} each time it was seen`,
        points: series.points
      })),
    [snapshots, timeZone]
  )
  return (
    <TimeChart
      title="Over time"
      ranges={ranges}
      {...(ranges[0] === undefined ? {} : { defaultRange: ranges[0].id })}
      empty={EMPTY}
      height={200}
    />
  )
}
