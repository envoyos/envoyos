/**
 * The Time picker page of the UI kit catalog. Pick a time of day on a 24-hour clock, or a 12-hour one, every quarter
 * hour.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import OfficeHours, { source as officeHoursSource } from "../../examples/time-picker/OfficeHours.tsx?example"
import Reminder, { source as reminderSource } from "../../examples/time-picker/Reminder.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Time picker",
  group: "Forms",
  order: 22,
  lead: "Pick a time of day on a 24-hour clock, or a 12-hour one, every quarter hour.",
  uses: ["@ui-sdk/react/select"]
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

/**
 * Renders the Time picker page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function TimePickerPage() {
  return (
    <>
      <Section title="A time">
        <Preview height="lg" code={reminderSource}>
          <Reminder />
        </Preview>
      </Section>

      <Section title="Times that can't be chosen">
        <Preview height="lg" code={officeHoursSource}>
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
