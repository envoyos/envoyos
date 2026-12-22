/**
 * Charts example: an area chart of monthly visitors with a range picker and the change against the previous range.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Chart, ChartCard } from "@envoyos/ui/chart"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

const TRAFFIC = [
  { month: "Jan", visitors: 18_200 },
  { month: "Feb", visitors: 21_400 },
  { month: "Mar", visitors: 19_800 },
  { month: "Apr", visitors: 24_900 },
  { month: "May", visitors: 28_300 },
  { month: "Jun", visitors: 26_700 },
  { month: "Jul", visitors: 31_500 },
  { month: "Aug", visitors: 34_800 },
  { month: "Sep", visitors: 33_100 },
  { month: "Oct", visitors: 38_600 },
  { month: "Nov", visitors: 41_200 },
  { month: "Dec", visitors: 44_900 }
]

// Each range compares against the one before it, so the longest range is half the year.
const RANGES = { "3M": 3, "6M": 6 } as const

type Range = keyof typeof RANGES

const isRange = (value: string | null): value is Range => value !== null && value in RANGES

const formatNumber = (value: number) => value.toLocaleString()

const formatChange = new Intl.NumberFormat("en", {
  style: "percent",
  signDisplay: "exceptZero",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

/**
 * An area chart of monthly visitors with a range picker and the change against the previous range.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Visitors() {
  const [range, setRange] = useState<Range>("6M")

  const months = TRAFFIC.slice(-RANGES[range])
  const previous = TRAFFIC.slice(-RANGES[range] * 2, -RANGES[range])

  const total = months.reduce((sum, month) => sum + month.visitors, 0)
  const before = previous.reduce((sum, month) => sum + month.visitors, 0)
  const change = (total - before) / before

  return (
    <ChartCard
      title="Visitors"
      value={formatNumber(total)}
      delta={formatChange.format(change)}
      trend={change > 0 ? "up" : change < 0 ? "down" : "flat"}
      actions={
        <SegmentedControl
          value={range}
          onValueChange={(next) => {
            if (isRange(next)) setRange(next)
          }}
          aria-label="Range"
        >
          <SegmentedControlItem value="3M">3M</SegmentedControlItem>
          <SegmentedControlItem value="6M">6M</SegmentedControlItem>
        </SegmentedControl>
      }
    >
      <Chart
        labels={months.map((month) => month.month)}
        series={[{ key: "visitors", label: "Visitors", values: months.map((month) => month.visitors) }]}
        label={`Visitors per month, last ${range}`}
        format={formatNumber}
      />
    </ChartCard>
  )
}
