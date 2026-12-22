/**
 * Tabs example: pill tabs that pick the range of a visitor count.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Tabs, TabsList, TabsTab } from "@envoyos/ui/tabs"
import { TextMorph } from "@envoyos/ui/text-morph"

const RANGES = {
  day: { visitors: "1,284", change: "+4.2%", label: "since yesterday" },
  week: { visitors: "9,410", change: "+12.8%", label: "since last week" },
  month: { visitors: "38,902", change: "+21.5%", label: "since last month" },
  all: { visitors: "412,390", change: "+318%", label: "since launch" }
} as const

type Range = keyof typeof RANGES

const isRange = (value: unknown): value is Range => typeof value === "string" && value in RANGES

/**
 * Pill tabs that pick the range of a visitor count.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Pill() {
  const [range, setRange] = useState<Range>("week")
  const stats = RANGES[range]

  return (
    <div className="flex min-w-0 max-w-full flex-col items-center gap-4">
      <Tabs
        value={range}
        onValueChange={(value) => {
          if (isRange(value)) setRange(value)
        }}
      >
        <TabsList variant="pill" aria-label="Range">
          <TabsTab value="day">Day</TabsTab>
          <TabsTab value="week">Week</TabsTab>
          <TabsTab value="month">Month</TabsTab>
          <TabsTab value="year" disabled>
            Year
          </TabsTab>
          <TabsTab value="all">All time</TabsTab>
        </TabsList>
      </Tabs>
      <div className="flex flex-col items-center gap-1" aria-live="polite">
        <span className="text-[13px] text-fg-muted">Visitors</span>
        <span className="text-[32px] leading-none font-semibold tracking-[-0.02em] tabular">
          <TextMorph>{stats.visitors}</TextMorph>
        </span>
        <span className="text-[13px] text-fg-muted">
          <span className="font-medium text-valid-fg">{stats.change}</span> {stats.label}
        </span>
      </div>
    </div>
  )
}
