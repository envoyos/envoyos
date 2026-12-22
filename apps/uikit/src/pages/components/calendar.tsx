/**
 * The Calendar page of the UI kit catalog. Pick a day or a range.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Limits, { source as limitsSource } from "../../examples/calendar/Limits.tsx?example"
import Range, { source as rangeSource } from "../../examples/calendar/Range.tsx?example"
import Single, { source as singleSource } from "../../examples/calendar/Single.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Calendar",
  group: "Forms",
  order: 20,
  lead: "Pick a day or a range.",
  uses: ["@ui-sdk/react/calendar", "motion"]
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

/**
 * Renders the Calendar page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function CalendarPage() {
  return (
    <>
      <Section title="Single">
        <Preview height="xl" code={singleSource}>
          <Single />
        </Preview>
      </Section>

      <Section title="Range">
        <Preview height="xl" code={rangeSource}>
          <Range />
        </Preview>
      </Section>

      <Section title="Limits">
        <Preview height="xl" code={limitsSource}>
          <Limits />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
