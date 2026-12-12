import { useCallback, useState } from "react"

import {
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerInput,
  DatePickerPreset,
  DatePickerSeparator,
  DatePickerTrigger
} from "@envoyos/ui/date-picker"
import { CalendarDaysIcon } from "@envoyos/ui/icons"
import { TextMorph } from "torph/react"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Date picker",
  group: "Forms",
  order: 19,
  lead: "Type a date or pick one.",
  uses: ["@ui-sdk/react/date-picker", "torph"]
}

// Built from local parts: toISOString would give tomorrow's date to evenings west of UTC.
function isoIn(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

const TODAY = isoIn(0)
const WEEK = [TODAY, isoIn(7)] as [string, string]
const MONTH = [TODAY, isoIn(30)] as [string, string]
const QUARTER = [TODAY, isoIn(90)] as [string, string]

const PRESETS = (
  <>
    <DatePickerPreset value={WEEK}>Next 7 days</DatePickerPreset>
    <DatePickerPreset value={MONTH}>Next 30 days</DatePickerPreset>
    <DatePickerPreset value={QUARTER}>Next 90 days</DatePickerPreset>
  </>
)

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" })
const MS_PER_DAY = 86_400_000
const dateOf = (iso: string) => new Date(`${iso}T00:00:00`)

type Picked = string | [string, string] | null

function Readout({ children }: { readonly children: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-fg-muted">
      <CalendarDaysIcon aria-hidden="true" className="size-4 text-icon" />
      <TextMorph className="tabular-nums">{children}</TextMorph>
    </p>
  )
}

function DueDate() {
  const [due, setDue] = useState<string | null>(null)
  const change = useCallback((next: Picked) => setDue(typeof next === "string" ? next : null), [])
  const days = due === null ? 0 : Math.round((dateOf(due).getTime() - dateOf(TODAY).getTime()) / MS_PER_DAY)
  return (
    <div className="flex w-full max-w-80 flex-col gap-3">
      <DatePicker value={due} onValueChange={change} min={TODAY}>
        <DatePickerInput aria-label="Due on" placeholder="Due date" />
        <DatePickerClear />
        <DatePickerTrigger />
        <DatePickerContent />
      </DatePicker>
      <Readout>
        {due === null ?
          "No due date" :
          days === 0 ?
          "Due today" :
          `Due ${DAY.format(dateOf(due))}, in ${days === 1 ? "1 day" : `${days} days`}`}
      </Readout>
    </div>
  )
}

function SprintDates() {
  const [range, setRange] = useState<[string, string] | null>(null)
  const change = useCallback((next: Picked) => setRange(Array.isArray(next) ? next : null), [])
  const days = range === null
    ? 0
    : Math.round((dateOf(range[1]).getTime() - dateOf(range[0]).getTime()) / MS_PER_DAY) + 1
  return (
    <div className="flex w-full max-w-96 flex-col gap-3">
      <DatePicker mode="range" value={range} onValueChange={change} min={TODAY}>
        <DatePickerInput aria-label="Sprint starts" placeholder="Starts" />
        <DatePickerSeparator />
        <DatePickerInput end aria-label="Sprint ends" placeholder="Ends" />
        <DatePickerTrigger />
        <DatePickerContent presets={PRESETS} />
      </DatePicker>
      <Readout>{range === null ? "Pick a range or a preset" : `A ${days} day sprint`}</Readout>
    </div>
  )
}

const PROPS = [
  {
    name: "mode",
    type: "\"single\" | \"range\"",
    default: "\"single\"",
    description: "Range renders an input for each end."
  },
  { name: "value / defaultValue", type: "string | [string, string]", description: "ISO dates." },
  { name: "min / max / unavailable", type: "…", description: "The same limits as Calendar." },
  { name: "end", type: "boolean", description: "On DatePickerInput: the range's end input." },
  {
    name: "presets",
    type: "ReactNode",
    description: "On DatePickerContent: a column of DatePickerPreset beside the calendar."
  }
] as const

export default function DatePickerPage() {
  return (
    <>
      <Section title="Single">
        <Preview
          height="lg"
          code={`<DatePicker value={due} onValueChange={setDue}>
  <DatePickerInput aria-label="Due on" placeholder="Due date" />
  <DatePickerClear />
  <DatePickerTrigger />
  <DatePickerContent />
</DatePicker>`}
        >
          <DueDate />
        </Preview>
      </Section>

      <Section title="Range with presets">
        <Preview
          height="lg"
          code={`<DatePicker mode="range" value={range} onValueChange={setRange}>
  <DatePickerInput aria-label="Starts" />
  <DatePickerSeparator />
  <DatePickerInput end aria-label="Ends" />
  <DatePickerTrigger />
  <DatePickerContent presets={presets} />
</DatePicker>`}
        >
          <SprintDates />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview>
          <DatePicker disabled defaultValue={TODAY}>
            <DatePickerInput aria-label="Due on" placeholder="Due date" />
            <DatePickerTrigger />
            <DatePickerContent />
          </DatePicker>
        </Preview>
      </Section>

      <Section title="Guidance">
        <Note tone="do">Say what the date controls in the label: “Due on”, not “Date”.</Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
