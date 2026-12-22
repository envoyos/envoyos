/**
 * Donut chart example: visits by source, with a range picker that moves the ring.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { DonutChart } from "@envoyos/ui/donut-chart"
import { GlobeIcon, LinkIcon, MailIcon, SearchIcon, Share2Icon } from "@envoyos/ui/icons"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

const RANGES = {
  "7d": { label: "7 days", visits: [4_048, 3_483, 2_190, 820, 682] },
  "30d": { label: "30 days", visits: [18_400, 12_900, 7_300, 4_100, 2_200] },
  "90d": { label: "90 days", visits: [57_040, 34_830, 26_280, 9_840, 7_260] }
} as const

type Range = keyof typeof RANGES

const isRange = (value: string | null): value is Range => value !== null && value in RANGES

const formatVisits = (value: number) => value.toLocaleString()

/**
 * Visits by source, with a range picker that moves the ring.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function TrafficSources() {
  const [range, setRange] = useState<Range>("30d")

  const [search, direct, social, referral, email] = RANGES[range].visits

  const segments = [
    {
      key: "search",
      label: "Search",
      value: search,
      color: "accent",
      icon: <SearchIcon aria-hidden="true" className="size-5 text-fg-muted" />
    },
    {
      key: "direct",
      label: "Direct",
      value: direct,
      color: "sky",
      icon: <GlobeIcon aria-hidden="true" className="size-5 text-fg-muted" />
    },
    {
      key: "social",
      label: "Social",
      value: social,
      color: "leaf",
      icon: <Share2Icon aria-hidden="true" className="size-5 text-fg-muted" />
    },
    {
      key: "referral",
      label: "Referral",
      value: referral,
      color: "sun",
      icon: <LinkIcon aria-hidden="true" className="size-5 text-fg-muted" />
    },
    {
      key: "email",
      label: "Email",
      value: email,
      color: "ember",
      icon: <MailIcon aria-hidden="true" className="size-5 text-fg-muted" />
    }
  ] as const

  return (
    <div className="flex w-full max-w-[560px] flex-col items-center gap-6">
      <SegmentedControl
        value={range}
        onValueChange={(next) => {
          if (isRange(next)) setRange(next)
        }}
        aria-label="Range"
      >
        <SegmentedControlItem value="7d">7 days</SegmentedControlItem>
        <SegmentedControlItem value="30d">30 days</SegmentedControlItem>
        <SegmentedControlItem value="90d">90 days</SegmentedControlItem>
      </SegmentedControl>
      <DonutChart
        segments={segments}
        label={`Visits in the last ${RANGES[range].label} by source`}
        centerLabel="Visits"
        format={formatVisits}
        className="w-full"
      />
    </div>
  )
}
