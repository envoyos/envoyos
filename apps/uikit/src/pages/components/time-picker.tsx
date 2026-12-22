import { useCallback, useState } from "react"

import { ClockIcon } from "@envoyos/ui/icons"
import { TimePicker } from "@envoyos/ui/time-picker"

import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Time picker",
  group: "Forms",
  order: 19,
  lead: "Pick a time of day on a 24-hour clock, or a 12-hour one, every quarter hour.",
  uses: ["@ui-sdk/react/select"]
}

// Office hours, as an example of times that can't be chosen: before 09:00 and from 18:00.
const outsideHours = (minutes: number) => minutes < 9 * 60 || minutes >= 18 * 60

const clock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC"
})
const named = (minutes: number) => clock.format(minutes * 60_000)

function Readout({ children }: { readonly children: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-fg-muted">
      <ClockIcon aria-hidden="true" className="size-4 text-icon" />
      <span className="tabular-nums">{children}</span>
    </p>
  )
}

function Reminder() {
  const [time, setTime] = useState<number | null>(21 * 60 + 30)
  const change = useCallback((minutes: number) => setTime(minutes), [])
  return (
    <div className="flex w-56 flex-col items-center gap-4">
      <TimePicker value={time} onValueChange={change} aria-label="Reminder time" className="w-full" />
      <Readout>{time === null ? "No time yet" : `Reminder at ${named(time)}`}</Readout>
    </div>
  )
}

function availability(minutes: number) {
  if (outsideHours(minutes)) return 0
  return minutes < 12 * 60 ? 0.75 : minutes < 14 * 60 ? 0.25 : 1
}

function OfficeHours() {
  const [time, setTime] = useState<number | null>(null)
  const change = useCallback((minutes: number) => setTime(minutes), [])
  return (
    <div className="flex w-56 flex-col items-center gap-4">
      <TimePicker
        value={time}
        onValueChange={change}
        isDisabled={outsideHours}
        shading={availability}
        placeholder="Pick a time"
        aria-label="Call time"
        className="w-full"
      />
      <Readout>{time === null ? "09:00 to 18:00" : `Call at ${named(time)}`}</Readout>
    </div>
  )
}

const PROPS = [
  { name: "value", type: "number | null", description: "Minutes after midnight; null before one is chosen." },
  { name: "onValueChange", type: "(minutes) => void", description: "Runs with the minutes after midnight chosen." },
  {
    name: "step",
    type: "number",
    default: "15",
    description:
      "Minutes between choices. A one-minute step uses separate hour and minute fields unless times have restrictions or shading."
  },
  {
    name: "isDisabled",
    type: "(minutes) => boolean",
    description: "Times that can't be chosen. They stay in the list, dimmed, so the day keeps its shape."
  },
  {
    name: "shading",
    type: "(minutes) => number",
    description: "Returns a value from 0 to 1 for the bar beside each time."
  },
  {
    name: "hourCycle",
    type: "\"h23\" | \"h12\"",
    default: "\"h23\"",
    description: "The clock times are named on: \"21:30\" or \"9:30 PM\"."
  },
  { name: "placeholder", type: "string", default: "\"Time\"", description: "Shown before a time is chosen." },
  { name: "size", type: "\"sm\" | \"md\" | \"lg\"", default: "\"md\"", description: "The field's height." }
] as const

export default function TimePickerPage() {
  return (
    <>
      <Section title="A time">
        <Preview height="lg" code={`<TimePicker value={minutes} onValueChange={setMinutes} />`}>
          <Reminder />
        </Preview>
      </Section>

      <Section title="Times that can't be chosen">
        <Preview
          height="lg"
          code={`<TimePicker value={minutes} onValueChange={setMinutes} isDisabled={outsideHours} shading={availability} />`}
        >
          <OfficeHours />
        </Preview>
        <Note>
          Longer bars indicate more people are available. Times outside office hours stay visible but cannot be
          selected.
        </Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
