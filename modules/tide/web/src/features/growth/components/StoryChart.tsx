import type { AnalyticsPoint } from "@envoyos/tide-domain/results/Results"
import { ChoiceSelect } from "../../../components/ChoiceSelect.tsx"

import { TimeChart } from "@envoyos/tide-ui/tide/charts/time-chart"
import { useMemo, useState } from "react"
import { STORY_METRICS, storyRanges } from "../model/story.ts"
import type { Metric } from "../model/table.ts"

const EMPTY = { title: "The curve starts with the next capture", line: "Open the post's analytics on X to add one." }

/**
 * One post's figures over the hours since it went out: impressions, engagements, profile visits or follows, picked
 * above the chart, over its first day, first three days or all of it.
 */
export function StoryChart({
  analytics,
  postedAt,
  timeZone
}: {
  readonly analytics: ReadonlyArray<AnalyticsPoint>
  readonly postedAt: number
  readonly timeZone: string
}) {
  const [metric, setMetric] = useState<Metric | "impressions">("impressions")
  const ranges = useMemo(
    () => storyRanges(analytics, metric, postedAt, timeZone),
    [analytics, metric, postedAt, timeZone]
  )
  const title = STORY_METRICS.find(([key]) => key === metric)?.[1] ?? "Impressions"

  return (
    <div className="flex flex-col gap-4">
      <ChoiceSelect label="Post metric" value={metric} choices={STORY_METRICS} onChange={setMetric} />
      <TimeChart key={metric} title={title} ranges={ranges} empty={EMPTY} height={240} />
    </div>
  )
}
