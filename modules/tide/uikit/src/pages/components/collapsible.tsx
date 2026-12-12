import { useCallback, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/tide-ui/collapsible"
import { Label } from "@envoyos/tide-ui/label"
import { Switch } from "@envoyos/tide-ui/switch"
import { toast } from "@envoyos/tide-ui/toast"
import {
  DollarSignIcon,
  type LucideIcon,
  MousePointerClickIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  UserPlusIcon,
  UsersIcon
} from "lucide-react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Collapsible",
  group: "Display",
  order: 7,
  lead: "One panel behind one trigger.",
  uses: ["@ui-sdk/react/collapsible"]
}

interface Metric {
  readonly name: string
  readonly value: string
  readonly change: string
  readonly up: boolean
  readonly Icon: LucideIcon
}

const METRICS: ReadonlyArray<Metric> = [
  { name: "Visitors", value: "12.4K", change: "+8.1%", up: true, Icon: UsersIcon },
  { name: "Signups", value: "312", change: "+4.6%", up: true, Icon: UserPlusIcon },
  { name: "Conversion", value: "2.5%", change: "−0.3%", up: false, Icon: MousePointerClickIcon },
  { name: "Revenue", value: "$4,190", change: "+12.0%", up: true, Icon: DollarSignIcon }
]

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

function Traffic() {
  const [open, setOpen] = useState(false)
  const change = useCallback((next: boolean) => setOpen(next), [])
  const hidden = METRICS.length - 2
  return (
    <Collapsible open={open} onOpenChange={change} className="w-full max-w-[380px]">
      <div className="flex items-center justify-between">
        <span className="font-semibold">Website traffic, last 7 days</span>
        <CollapsibleTrigger>{open ? "Show less" : `Show ${hidden} more`}</CollapsibleTrigger>
      </div>
      <dl className="m-0 mt-2 flex flex-col">
        {METRICS.slice(0, 2).map((metric) => <MetricRow key={metric.name} metric={metric} />)}
      </dl>
      <CollapsiblePanel>
        <dl className="m-0 flex flex-col">
          {METRICS.slice(2).map((metric) => <MetricRow key={metric.name} metric={metric} />)}
        </dl>
      </CollapsiblePanel>
    </Collapsible>
  )
}

function SettingSwitch({ id, title, defaultChecked }: {
  readonly id: string
  readonly title: string
  readonly defaultChecked: boolean
}) {
  return (
    <div className="flex h-12 items-center justify-between rounded-md bg-field px-3">
      <Label htmlFor={id} className="font-normal">{title}</Label>
      <Switch id={id} defaultChecked={defaultChecked} />
    </div>
  )
}

const save = () => toast.success("Workspace settings saved")

const PROPS = [
  {
    name: "open / defaultOpen",
    type: "boolean",
    description: "Collapsible: control or seed the state."
  },
  {
    name: "onOpenChange",
    type: "(open, details) => void",
    description: "Collapsible: runs when it wants to change."
  },
  {
    name: "chevron",
    type: "boolean",
    default: "true",
    description: "CollapsibleTrigger: trailing chevron that flips."
  },
  {
    name: "keepMounted",
    type: "boolean",
    description: "CollapsiblePanel: keep content in the page while closed."
  }
] as const

export default function CollapsiblePage() {
  return (
    <>
      <Section title="Advanced settings">
        <Preview
          height="lg"
          code={`<Collapsible>\n  <CollapsibleTrigger>Advanced</CollapsibleTrigger>\n  <CollapsiblePanel>…</CollapsiblePanel>\n</Collapsible>`}
        >
          <div className="w-full max-w-[400px] rounded-2xl bg-bg p-5 shadow-card dark:bg-bg-2">
            <div className="flex h-12 items-center justify-between font-medium">
              Workspace <span className="font-normal text-fg-muted">Acme</span>
            </div>
            <Collapsible className="mt-2">
              <CollapsibleTrigger>Advanced</CollapsibleTrigger>
              <CollapsiblePanel className="pt-3">
                <div className="flex flex-col gap-2 text-[15px]">
                  <SettingSwitch id="backups" title="Automatic backups every 15 minutes" defaultChecked />
                  <SettingSwitch id="summary" title="Daily summary at 08:00" defaultChecked={false} />
                  <SettingSwitch id="public" title="Public project links" defaultChecked={false} />
                </div>
              </CollapsiblePanel>
            </Collapsible>
            <Button block onClick={save} className="mt-4">
              Save changes
            </Button>
          </div>
        </Preview>
      </Section>

      <Section title="Show more">
        <Preview
          code={`<Collapsible open={open} onOpenChange={setOpen}>\n  <CollapsibleTrigger>{open ? "Show less" : "Show 2 more"}</CollapsibleTrigger>\n  <CollapsiblePanel>…</CollapsiblePanel>\n</Collapsible>`}
        >
          <Traffic />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview height="sm" code={`<Collapsible disabled>…</Collapsible>`}>
          <Collapsible disabled>
            <CollapsibleTrigger>Advanced, locked by your workspace</CollapsibleTrigger>
            <CollapsiblePanel>Hidden.</CollapsiblePanel>
          </Collapsible>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
