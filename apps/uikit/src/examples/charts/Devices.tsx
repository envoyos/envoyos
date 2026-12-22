/**
 * Charts example: a line chart of visitors by device, with the change since the month before.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Chart, ChartCard, type ChartSeries } from "@envoyos/ui/chart"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const SERIES: ReadonlyArray<ChartSeries> = [
  {
    key: "desktop",
    label: "Desktop",
    values: [10_556, 12_412, 11_484, 14_442, 16_414, 15_486, 18_270, 20_184, 19_198, 22_388, 23_896, 26_042],
    color: "accent"
  },
  {
    key: "mobile",
    label: "Mobile",
    values: [7_644, 8_988, 8_316, 10_458, 11_886, 11_214, 13_230, 14_616, 13_902, 16_212, 17_304, 18_858],
    color: "sky"
  }
]

const DEVICES = { all: "All", desktop: "Desktop", mobile: "Mobile" } as const

type Device = keyof typeof DEVICES

const isDevice = (value: string | null): value is Device => value !== null && value in DEVICES

const formatNumber = (value: number) => value.toLocaleString()

const formatChange = new Intl.NumberFormat("en", {
  style: "percent",
  signDisplay: "exceptZero",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
})

/**
 * A line chart of visitors by device, with the change since the month before.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Devices() {
  const [device, setDevice] = useState<Device>("all")

  const series = device === "all" ? SERIES : SERIES.filter((line) => line.key === device)

  const december = series.reduce((sum, line) => sum + (line.values.at(-1) ?? 0), 0)
  const november = series.reduce((sum, line) => sum + (line.values.at(-2) ?? 0), 0)
  const change = (december - november) / november

  return (
    <ChartCard
      title="Visitors in December"
      value={formatNumber(december)}
      delta={formatChange.format(change)}
      trend={change > 0 ? "up" : change < 0 ? "down" : "flat"}
      actions={
        <SegmentedControl
          value={device}
          onValueChange={(next) => {
            if (isDevice(next)) setDevice(next)
          }}
          aria-label="Device"
        >
          <SegmentedControlItem value="all">All</SegmentedControlItem>
          <SegmentedControlItem value="desktop">Desktop</SegmentedControlItem>
          <SegmentedControlItem value="mobile">Mobile</SegmentedControlItem>
        </SegmentedControl>
      }
    >
      <Chart
        type="line"
        labels={MONTHS}
        series={series}
        label={`${DEVICES[device]} visitors per month, last 12 months`}
        format={formatNumber}
      />
    </ChartCard>
  )
}
