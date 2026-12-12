import type { PostStory } from "@envoyos/tide-domain/results/Results"
import { Figure } from "@envoyos/tide-ui/tide/figure"
import { type Stat, StatStrip } from "@envoyos/tide-ui/tide/overview/stat-strip"
import { useMemo } from "react"
import { DataCard } from "../../../components/DataCard.tsx"
import { againstMedian } from "../model/story.ts"
import { metricOf, rateOf } from "../model/table.ts"

const HOUR = 3_600_000
const PERCENT = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 })
const DASH = <span className="text-fg-subtle">–</span>

const figure = (value: number | null) => (value === null ? DASH : <Figure value={value} />)

/**
 * The post's numbers at a glance: impressions now against the account's median, at 24 and 72 hours, and the
 * engagement rate with the profile visits and follows it brought.
 */
export function CheckpointsCard({ story, median }: { readonly story: PostStory; readonly median: number | null }) {
  const stats = useMemo((): ReadonlyArray<Stat> => {
    const posted = story.card.post.createdAt.epochMilliseconds
    const after = (hours: number) =>
      story.analytics.find((point) => point.at.epochMilliseconds >= posted + hours * HOUR) ?? null
    const latest = story.analytics.at(-1) ?? null
    const seen = latest?.impressions ?? story.card.post.counts.views
    const rate = rateOf(latest)
    const compared = median === null ? null : againstMedian(seen, median)
    return [
      { label: "Seen", value: figure(seen), ...(compared === null ? {} : { detail: compared }) },
      { label: "At 24h", value: figure(after(24)?.impressions ?? null), detail: "Impressions" },
      { label: "At 72h", value: figure(after(72)?.impressions ?? null), detail: "Impressions" },
      {
        label: "Engaged",
        value: rate === null ? DASH : PERCENT.format(rate),
        detail: `${metricOf(latest, "profileVisits") ?? 0} visits, ${metricOf(latest, "follows") ?? 0} follows`
      }
    ]
  }, [median, story])
  return (
    <DataCard title="How it did">
      <StatStrip stats={stats} />
    </DataCard>
  )
}
