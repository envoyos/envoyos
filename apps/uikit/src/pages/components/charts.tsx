import { useCallback, useMemo, useState } from "react"

import { Chart, ChartCard, type ChartSeries } from "@envoyos/ui/chart"
import { LogOutIcon, MousePointerClickIcon, UserPlusIcon, UsersIcon } from "@envoyos/ui/icons"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Sparkline } from "@envoyos/ui/sparkline"
import { StatusDistribution } from "@envoyos/ui/status-distribution"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { PAYMENTS, TRAFFIC } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Charts",
  group: "Data",
  order: 1,
  lead: "Area, line and bar charts with a headline figure.",
  uses: ["@tanstack/charts", "torph"]
}

const RANGES = { "3M": 3, "6M": 6, "12M": 12 } as const

type Range = keyof typeof RANGES

const RANGE_KEYS = Object.keys(RANGES) as Array<Range>

function RangePicker({
  value,
  onChange
}: {
  readonly value: Range
  readonly onChange: (value: Range) => void
}) {
  const change = useCallback(
    (next: string | null) => {
      if (next && next in RANGES) {
        onChange(next as Range)
      }
    },
    [onChange]
  )
  return (
    <SegmentedControl value={value} onValueChange={change} aria-label="Range">
      {RANGE_KEYS.map((key) => (
        <SegmentedControlItem key={key} value={key}>
          {key}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

const formatNumber = (value: number) => value.toLocaleString()
const formatMoney = (value: number) => `$${value.toLocaleString()}`

function VisitorsCard() {
  const [range, setRange] = useState<Range>("6M")
  const months = useMemo(() => TRAFFIC.slice(-RANGES[range]), [range])
  const previous = TRAFFIC.slice(-RANGES[range] * 2, -RANGES[range])
  const picker = useMemo(() => <RangePicker value={range} onChange={setRange} />, [range])
  const total = months.reduce((sum, month) => sum + month.visitors, 0)
  const before = previous.reduce((sum, month) => sum + month.visitors, 0) || total
  const change = ((total - before) / before) * 100
  const labels = useMemo(() => months.map((month) => month.month), [months])
  const series = useMemo<ReadonlyArray<ChartSeries>>(
    () => [{ key: "visitors", label: "Visitors", values: months.map((month) => month.visitors) }],
    [months]
  )
  return (
    <ChartCard
      title="Visitors"
      value={total.toLocaleString()}
      delta={`${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}
      trend={change >= 0 ? "up" : "down"}
      actions={picker}
    >
      <Chart
        labels={labels}
        series={series}
        label={`Visitors per month, last ${range}`}
        format={formatNumber}
      />
    </ChartCard>
  )
}

const MONTH_LABELS = TRAFFIC.map((month) => month.month)

const DEVICES = { all: "All", desktop: "Desktop", mobile: "Mobile" } as const

type Device = keyof typeof DEVICES

const DEVICE_KEYS = Object.keys(DEVICES) as Array<Device>

const isDevice = (value: string | null): value is Device => value !== null && value in DEVICES

const DEVICE_SERIES: ReadonlyArray<ChartSeries> = [
  {
    key: "desktop",
    label: "Desktop",
    values: TRAFFIC.map((month) => Math.round(month.visitors * 0.58)),
    color: "accent"
  },
  {
    key: "mobile",
    label: "Mobile",
    values: TRAFFIC.map((month) => Math.round(month.visitors * 0.42)),
    color: "sky"
  }
]

function DevicesCard() {
  const [device, setDevice] = useState<Device>("all")
  const change = useCallback((next: string | null) => {
    if (isDevice(next)) {
      setDevice(next)
    }
  }, [])
  const series = useMemo(
    () => (device === "all" ? DEVICE_SERIES : DEVICE_SERIES.filter((line) => line.key === device)),
    [device]
  )
  const total = series.reduce((sum, line) => sum + (line.values.at(-1) ?? 0), 0)
  const picker = useMemo(
    () => (
      <SegmentedControl value={device} onValueChange={change} aria-label="Device">
        {DEVICE_KEYS.map((key) => (
          <SegmentedControlItem key={key} value={key}>
            {DEVICES[key]}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    ),
    [change, device]
  )
  return (
    <ChartCard title="Visitors in December" value={formatNumber(total)} delta="+9.0%" actions={picker}>
      <Chart
        type="line"
        labels={MONTH_LABELS}
        series={series}
        label={`${DEVICES[device]} visitors per month, last 12 months`}
        format={formatNumber}
      />
    </ChartCard>
  )
}

const SIGNUP_SERIES: ReadonlyArray<ChartSeries> = [
  { key: "signups", label: "Signups", values: TRAFFIC.map((month) => month.signups), color: "leaf" }
]
const SIGNUP_TOTAL = TRAFFIC.reduce((sum, month) => sum + month.signups, 0)

const METHODS = ["card", "bank", "paypal"] as const
const METHOD_LABELS = ["Card", "Bank transfer", "PayPal"]
const METHOD_VALUES = METHODS.map((method) =>
  PAYMENTS.filter((payment) => payment.method === method && payment.status === "paid").reduce(
    (sum, payment) => sum + payment.amount,
    0
  )
)
const METHOD_SERIES: ReadonlyArray<ChartSeries> = [
  { key: "revenue", label: "Revenue", values: METHOD_VALUES, color: "sky" }
]
const METHOD_TOTAL = METHOD_VALUES.reduce((sum, value) => sum + value, 0)

const SPARKS = [
  {
    title: "Visitors",
    Icon: UsersIcon,
    value: "44.9K",
    delta: "+9.1%",
    color: "accent",
    values: TRAFFIC.map((month) => month.visitors)
  },
  {
    title: "Signups",
    Icon: UserPlusIcon,
    value: "1,720",
    delta: "+8.2%",
    color: "sky",
    values: TRAFFIC.map((month) => month.signups)
  },
  {
    title: "Conversion",
    Icon: MousePointerClickIcon,
    value: "3.8%",
    delta: "+0.1%",
    color: "leaf",
    values: TRAFFIC.map((month) => Math.round((month.signups / month.visitors) * 1000))
  },
  {
    title: "Bounce rate",
    Icon: LogOutIcon,
    value: "41%",
    delta: "−2.3%",
    color: "ember",
    values: [48, 47, 49, 46, 45, 46, 44, 43, 44, 42, 42, 41]
  }
] as const

const CHART_PROPS = [
  { name: "type", type: "\"area\" | \"line\" | \"bar\"", default: "\"area\"", description: "Mark shape." },
  {
    name: "labels",
    type: "readonly string[]",
    description: "One per point or bar, along the x axis."
  },
  {
    name: "series",
    type: "readonly ChartSeries[]",
    description: "Each with key, label, values and an optional colour."
  },
  { name: "label", type: "string", description: "Read to screen readers in place of the drawing." },
  {
    name: "height",
    type: "number",
    default: "240",
    description: "Total height including axis labels."
  },
  {
    name: "format",
    type: "(value: number) => string",
    default: "compact",
    description: "Tooltip values."
  },
  {
    name: "axisFormat",
    type: "(value: number) => string",
    default: "compact",
    description: "Y axis ticks."
  }
] as const

const CARD_PROPS = [
  { name: "title", type: "string", description: "What the figure measures." },
  { name: "value", type: "string", description: "The figure; morphs when it changes." },
  { name: "delta", type: "string", description: "Change against the previous range." },
  {
    name: "trend",
    type: "\"up\" | \"down\" | \"flat\"",
    default: "\"up\"",
    description: "Colours the delta."
  },
  {
    name: "actions",
    type: "ReactNode",
    description: "Top-right controls, usually a range picker."
  }
] as const

export default function ChartsPage() {
  const [selected, setSelected] = useState<Array<string>>([])
  const items = [
    { name: "Completed", count: 17, kind: "completed" },
    { name: "Running", count: 2, kind: "running" },
    { name: "Failed", count: 1, kind: "failed" }
  ] as const
  return (
    <>
      <Section title="Area">
        <Preview
          height="xl"
          className="block p-4 sm:p-6"
          code={`<ChartCard title="Visitors" value="171,500" delta="+12.4%" actions={<RangePicker />}>
  <Chart labels={labels} series={[{ key: "visitors", label: "Visitors", values }]} label="Visitors per month" />
</ChartCard>`}
        >
          <VisitorsCard />
        </Preview>
      </Section>

      <Section title="Line">
        <Preview
          height="xl"
          className="block p-4 sm:p-6"
          code={`<ChartCard title="Visitors in December" value={total} actions={<DevicePicker />}>
  <Chart type="line" labels={months} series={device === "all" ? [desktop, mobile] : [chosen]} label="Visitors by device" />
</ChartCard>`}
        >
          <DevicesCard />
        </Preview>
      </Section>

      <Section title="Status distribution">
        <Preview
          code={"<StatusDistribution label=\"Runs by status\" items={items} selected={selected} toggle={toggle} />"}
        >
          <div className="w-full">
            <StatusDistribution
              label="Runs by status"
              items={items}
              selected={selected}
              toggle={(name) =>
                setSelected((values) => values.includes(name) ? values.filter((v) => v !== name) : [...values, name])}
            />
          </div>
        </Preview>
      </Section>
      <Section title="Bar">
        <Preview
          height="xl"
          className="block p-4 sm:p-6"
          code={`<Chart type="bar" labels={months} series={[signups]} format={formatNumber} label="Signups per month" />`}
        >
          <div className="grid w-full gap-4">
            <ChartCard title="Monthly signups" value={formatNumber(SIGNUP_TOTAL)} delta="+21.6%">
              <Chart
                type="bar"
                labels={MONTH_LABELS}
                series={SIGNUP_SERIES}
                label="Signups per month, last 12 months"
                format={formatNumber}
                height={220}
              />
            </ChartCard>
            <ChartCard title="Revenue by payment method" value={formatMoney(METHOD_TOTAL)} delta="+5.1%">
              <Chart
                type="bar"
                labels={METHOD_LABELS}
                series={METHOD_SERIES}
                label="Paid revenue by payment method"
                format={formatMoney}
                height={220}
              />
            </ChartCard>
          </div>
        </Preview>
      </Section>

      <Section title="Sparklines">
        <Preview
          height="sm"
          className="block p-4 sm:p-6"
          code={`<Sparkline values={lastTwelveMonths} color="sky" label="Signups, last 12 months" />`}
        >
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SPARKS.map((spark) => (
              <div
                key={spark.title}
                className="flex flex-col gap-3 rounded-xl bg-bg p-4 shadow-card"
              >
                <span className="flex items-center gap-2 text-[13px] font-medium text-fg-muted">
                  <spark.Icon aria-hidden="true" className="size-4 text-icon" />
                  {spark.title}
                </span>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-2xl font-semibold tracking-[-0.03em] whitespace-nowrap text-ink tabular">
                    {spark.value}
                  </span>
                  <span
                    className={spark.delta.startsWith("−")
                      ? "text-[13px] font-semibold text-danger-fg"
                      : "text-[13px] font-semibold text-valid-fg"}
                  >
                    {spark.delta}
                  </span>
                </div>
                <Sparkline
                  values={spark.values}
                  color={spark.color}
                  label={`${spark.title}, last 12 months`}
                />
              </div>
            ))}
          </div>
        </Preview>
      </Section>

      <Section title="Chart props">
        <PropsTable rows={CHART_PROPS} />
      </Section>
      <Section title="ChartCard props">
        <PropsTable rows={CARD_PROPS} />
      </Section>
    </>
  )
}
