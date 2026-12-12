import { useCallback, useState } from "react"

import { Calendar } from "@envoyos/ui/calendar"
import { CalendarDaysIcon } from "@envoyos/ui/icons"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Calendar",
  group: "Forms",
  order: 18,
  lead: "Pick a day or a range.",
  uses: ["@ui-sdk/react/calendar", "motion", "torph"]
}

const SPRINT: [string, string] = ["2026-12-08", "2026-12-14"]
const WEEKENDS = { weekday: [0, 6] } as const
const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" })
const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
const MS_PER_DAY = 86_400_000

// ISO dates are calendar days; reading them at local midnight keeps the weekday right in every time zone.
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`)

type Picked = string | Array<string> | null

function Readout({ children }: { readonly children: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-fg-muted">
      <CalendarDaysIcon aria-hidden="true" className="size-4 text-icon" />
      <TextMorph className="tabular-nums">{children}</TextMorph>
    </p>
  )
}

function DueDate() {
  const [day, setDay] = useState<string | null>("2026-12-18")
  const change = useCallback((next: Picked) => setDay(typeof next === "string" ? next : null), [])
  return (
    <div className="flex flex-col items-center gap-4">
      <Calendar value={day} onValueChange={change} weekStartsOn={1} />
      <Readout>{day === null ? "No due date" : `Due ${DAY.format(dateOf(day))}`}</Readout>
    </div>
  )
}

function Sprint() {
  const [range, setRange] = useState<[string, string] | null>(SPRINT)
  const change = useCallback((next: Picked) => {
    setRange(Array.isArray(next) && next.length === 2 ? [next[0] ?? "", next[1] ?? ""] : null)
  }, [])
  const days = range === null
    ? 0
    : Math.round((dateOf(range[1]).getTime() - dateOf(range[0]).getTime()) / MS_PER_DAY) + 1
  return (
    <div className="flex flex-col items-center gap-4">
      <Calendar mode="range" value={range} onValueChange={change} weekStartsOn={1} />
      <Readout>
        {range === null ?
          "Pick the first and last day" :
          `${SHORT.format(dateOf(range[0]))} to ${SHORT.format(dateOf(range[1]))}, ${days} days`}
      </Readout>
    </div>
  )
}

function Booking() {
  const [day, setDay] = useState<string | null>(null)
  const change = useCallback((next: Picked) => setDay(typeof next === "string" ? next : null), [])
  return (
    <div className="flex flex-col items-center gap-4">
      <Calendar value={day} onValueChange={change} min="2026-12-07" unavailable={WEEKENDS} weekStartsOn={1} />
      <Readout>{day === null ? "Weekdays from December 7" : `Call booked for ${DAY.format(dateOf(day))}`}</Readout>
    </div>
  )
}

const PROPS = [
  {
    name: "mode",
    type: "\"single\" | \"multiple\" | \"range\"",
    default: "\"single\"",
    description: "How days are picked."
  },
  {
    name: "value / defaultValue",
    type: "string | string[] | [string, string]",
    description: "ISO dates."
  },
  {
    name: "min / max",
    type: "string",
    description: "The first and last ISO dates that can be picked."
  },
  {
    name: "unavailable",
    type: "DateMatchers",
    description: "Days that stay focusable but can't be picked: dates, ranges, weekdays."
  },
  { name: "months", type: "number", default: "1", description: "Months shown side by side." },
  {
    name: "weekStartsOn",
    type: "number",
    default: "0",
    description: "0 for Sunday, 1 for Monday."
  },
  {
    name: "bare",
    type: "boolean",
    default: "false",
    description: "Drop the card, for use inside a popup."
  }
] as const

export default function CalendarPage() {
  return (
    <>
      <Section title="Single">
        <Preview height="xl" code={`<Calendar value={day} onValueChange={setDay} />`}>
          <DueDate />
        </Preview>
      </Section>

      <Section title="Range">
        <Preview
          height="xl"
          code={`<Calendar mode="range" value={range} onValueChange={setRange} />`}
        >
          <Sprint />
        </Preview>
      </Section>

      <Section title="Limits">
        <Preview
          height="xl"
          code={`<Calendar value={day} onValueChange={setDay} min="2026-12-07" unavailable={{ weekday: [0, 6] }} />`}
        >
          <Booking />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
