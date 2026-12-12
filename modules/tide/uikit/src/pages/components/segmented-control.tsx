import { type ReactNode, useCallback, useState } from "react"

import { Avatar } from "@envoyos/tide-ui/avatar"
import { Badge } from "@envoyos/tide-ui/badge"
import { MorphHeight, MorphSwap } from "@envoyos/tide-ui/morph"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import {
  ActivityIcon,
  FolderIcon,
  GlobeIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  ListIcon,
  UsersIcon
} from "lucide-react"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import { avatar, PROJECTS, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Segmented control",
  group: "Forms",
  order: 13,
  lead: "Pick one option from a short row.",
  uses: ["@ui-sdk/react/segmented-control", "web-haptics"]
}

const VIEWS = ["Overview", "Activity", "Members"] as const
const ORDER: Record<string, number> = { Overview: 0, Activity: 1, Members: 2 }
const VIEW_ICONS: Record<string, ReactNode> = {
  Overview: <LayoutDashboardIcon aria-hidden="true" />,
  Activity: <ActivityIcon aria-hidden="true" />,
  Members: <UsersIcon aria-hidden="true" />
}

const PANES: Record<string, ReadonlyArray<{ readonly label: string; readonly username?: string }>> = {
  Overview: [
    { label: "3 active projects" },
    { label: "12 open tasks" },
    { label: "2 invoices due this week" }
  ],
  Activity: [
    { label: "Lee Robinson merged a pull request, 2h", username: "leerob" },
    { label: "Emil Kowalski commented on Design system, 1d", username: "emilkowalski" }
  ],
  Members: TEAM.slice(0, 4).map((member) => ({ label: member.name, username: member.username }))
}

const PROPS = [
  { name: "value / defaultValue", type: "string | null", description: "The checked item's value." },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Also plays a selection haptic."
  },
  {
    name: "size",
    type: "\"sm\" | \"md\" | \"lg\"",
    default: "\"md\"",
    description: "32, 40 or 48px tall."
  },
  {
    name: "block",
    type: "boolean",
    default: "false",
    description: "Fill the width; items share it equally."
  },
  {
    name: "orientation",
    type: "\"horizontal\" | \"vertical\"",
    default: "\"horizontal\"",
    description: "Which way items run."
  }
] as const

function Tabs() {
  const [view, setView] = useState<string>("Overview")
  const [direction, setDirection] = useState(1)
  const change = useCallback(
    (next: string | null) => {
      if (!next) {
        return
      }
      setDirection((ORDER[next] ?? 0) >= (ORDER[view] ?? 0) ? 1 : -1)
      setView(next)
    },
    [view]
  )
  const rows = PANES[view] ?? []
  return (
    <div className="flex w-full max-w-96 flex-col gap-4">
      <SegmentedControl block value={view} onValueChange={change} aria-label="View">
        {VIEWS.map((item) => (
          <SegmentedControlItem key={item} value={item}>
            {VIEW_ICONS[item]}
            {item}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <MorphHeight className="rounded-lg bg-bg shadow-hairline">
        <MorphSwap id={view} direction={direction}>
          <ul className="[&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
            {rows.map((row) => (
              <li key={row.label} className="flex h-12 items-center gap-3 px-4 text-[15px] font-medium">
                {row.username === undefined
                  ? null
                  : <Avatar name={row.label} src={avatar(row.username)} size="sm" />}
                {row.label}
              </li>
            ))}
          </ul>
        </MorphSwap>
      </MorphHeight>
    </div>
  )
}

const STATUSES = ["all", "active", "paused", "archived"] as const

const STATUS_TONE = { active: "live", paused: "paused", archived: "neutral" } as const

function StatusFilter() {
  const [status, setStatus] = useState<string>("all")
  const change = useCallback((next: string | null) => setStatus(next ?? "all"), [])
  const shown = status === "all" ? PROJECTS : PROJECTS.filter((project) => project.status === status)
  return (
    <div className="flex w-full max-w-[440px] flex-col items-center gap-4">
      <SegmentedControl value={status} onValueChange={change} aria-label="Project status">
        {STATUSES.map((item) => (
          <SegmentedControlItem key={item} value={item} className="capitalize">
            {item}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <MorphHeight className="w-full rounded-lg bg-bg shadow-hairline">
        <ul aria-live="polite" className="[&>*+*]:shadow-[inset_0_1px_0_var(--color-hairline)]">
          {shown.map((project) => (
            <li key={project.id} className="flex h-12 items-center gap-3 px-4">
              <FolderIcon aria-hidden="true" className="size-[18px] shrink-0 text-icon" />
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{project.name}</span>
              <Badge size="sm" tone={STATUS_TONE[project.status]} className="capitalize">
                {project.status}
              </Badge>
            </li>
          ))}
        </ul>
      </MorphHeight>
    </div>
  )
}

export default function SegmentedControlPage() {
  return (
    <>
      <Section title="Default">
        {/* Top-aligned and tall enough for every project, so a shorter list never moves the control. */}
        <Preview
          height="xl"
          className="items-start"
          code={`<SegmentedControl value={status} onValueChange={setStatus}>\n  <SegmentedControlItem value="all">All</SegmentedControlItem>\n  <SegmentedControlItem value="active">Active</SegmentedControlItem>\n  …\n</SegmentedControl>`}
        >
          <StatusFilter />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview
          code={`<SegmentedControlItem value="archived" disabled>Archived</SegmentedControlItem>\n<SegmentedControl disabled>…</SegmentedControl>`}
        >
          <Specimen label="one item">
            <SegmentedControl defaultValue="all" aria-label="Status, one disabled">
              <SegmentedControlItem value="all">All</SegmentedControlItem>
              <SegmentedControlItem value="active">Active</SegmentedControlItem>
              <SegmentedControlItem value="archived" disabled>
                Archived
              </SegmentedControlItem>
            </SegmentedControl>
          </Specimen>
          <Specimen label="whole control">
            <SegmentedControl disabled defaultValue="all" aria-label="Status, disabled">
              <SegmentedControlItem value="all">All</SegmentedControlItem>
              <SegmentedControlItem value="active">Active</SegmentedControlItem>
            </SegmentedControl>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Sizes and icons">
        <Preview code={`<SegmentedControl size="sm">…</SegmentedControl>`}>
          <Specimen label="sm">
            <SegmentedControl size="sm" defaultValue="list" aria-label="Layout, small">
              <SegmentedControlItem value="list" aria-label="List">
                <ListIcon aria-hidden="true" />
              </SegmentedControlItem>
              <SegmentedControlItem value="grid" aria-label="Grid">
                <LayoutGridIcon aria-hidden="true" />
              </SegmentedControlItem>
            </SegmentedControl>
          </Specimen>
          <Specimen label="md">
            <SegmentedControl defaultValue="all" aria-label="Workspace">
              <SegmentedControlItem value="all">
                <GlobeIcon aria-hidden="true" />
                All
              </SegmentedControlItem>
              <SegmentedControlItem value="personal">Personal</SegmentedControlItem>
              <SegmentedControlItem value="team">Team</SegmentedControlItem>
            </SegmentedControl>
          </Specimen>
          <Specimen label="lg">
            <SegmentedControl size="lg" defaultValue="month" aria-label="Period">
              <SegmentedControlItem value="week">Week</SegmentedControlItem>
              <SegmentedControlItem value="month">Month</SegmentedControlItem>
              <SegmentedControlItem value="all">All time</SegmentedControlItem>
            </SegmentedControl>
          </Specimen>
        </Preview>
      </Section>

      <Section title="Switching views">
        <Preview
          height="lg"
          code={`<SegmentedControl block value={view} onValueChange={setView}>…</SegmentedControl>\n<MorphHeight><MorphSwap id={view}>…</MorphSwap></MorphHeight>`}
        >
          <Tabs />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
