/**
 * The Date picker page of the UI kit catalog. Type a date or pick one.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Disabled, { source as disabledSource } from "../../examples/date-picker/Disabled.tsx?example"
import RangePresets, { source as rangePresetsSource } from "../../examples/date-picker/RangePresets.tsx?example"
import Single, { source as singleSource } from "../../examples/date-picker/Single.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Date picker",
  group: "Forms",
  order: 21,
  lead: "Type a date or pick one.",
  uses: ["@ui-sdk/react/date-picker"]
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

/**
 * Renders the Date picker page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function DatePickerPage() {
  return (
    <>
      <Section title="Single">
        <Preview height="lg" code={singleSource}>
          <Single />
        </Preview>
      </Section>

      <Section title="Range with presets">
        <Preview height="lg" code={rangePresetsSource}>
          <RangePresets />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview code={disabledSource}>
          <Disabled />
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
