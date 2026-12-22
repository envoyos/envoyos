/**
 * Collapsible example: a metrics list that shows two rows and reveals the rest.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/ui/collapsible"
import {
  DollarSignIcon,
  MousePointerClickIcon,
  type SystemIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  UserPlusIcon,
  UsersIcon
} from "@envoyos/ui/icons"

interface Metric {
  readonly name: string
  readonly value: string
  readonly change: string
  readonly up: boolean
  readonly Icon: SystemIcon
}

const METRICS: ReadonlyArray<Metric> = [
  { name: "Visitors", value: "12.4K", change: "+8.1%", up: true, Icon: UsersIcon },
  { name: "Signups", value: "312", change: "+4.6%", up: true, Icon: UserPlusIcon },
  { name: "Conversion", value: "2.5%", change: "−0.3%", up: false, Icon: MousePointerClickIcon },
  { name: "Revenue", value: "$4,190", change: "+12.0%", up: true, Icon: DollarSignIcon }
]

const VISIBLE = 2

function MetricRow({ metric }: { readonly metric: Metric }) {
  const Trend = metric.up ? TrendingUpIcon : TrendingDownIcon

  return (
    <div className="flex h-11 items-center gap-3">
      <metric.Icon aria-hidden="true" className="size-4 text-icon" />
      <dt className="flex-1 text-fg-muted">{metric.name}</dt>
      <dd className="m-0 font-medium tabular">{metric.value}</dd>
      <dd
        className={`m-0 flex w-20 items-center justify-end gap-1 text-sm font-medium tabular ${
          metric.up ? "text-valid-fg" : "text-danger-fg"
        }`}
      >
        <Trend aria-hidden="true" className="size-3.5" />
        {metric.change}
      </dd>
    </div>
  )
}

/**
 * A metrics list that shows two rows and reveals the rest.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ShowMore() {
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="w-full max-w-[380px]">
      <div className="flex items-center justify-between">
        <span className="font-semibold">Website traffic, last 7 days</span>
        <CollapsibleTrigger>{open ? "Show less" : `Show ${METRICS.length - VISIBLE} more`}</CollapsibleTrigger>
      </div>
      <dl className="m-0 mt-2 flex flex-col">
        {METRICS.slice(0, VISIBLE).map((metric) => <MetricRow key={metric.name} metric={metric} />)}
      </dl>
      <CollapsiblePanel>
        <dl className="m-0 flex flex-col">
          {METRICS.slice(VISIBLE).map((metric) => <MetricRow key={metric.name} metric={metric} />)}
        </dl>
      </CollapsiblePanel>
    </Collapsible>
  )
}
