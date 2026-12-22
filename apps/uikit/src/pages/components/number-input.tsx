/**
 * The Number input page of the UI kit catalog. A number field with steppers and scrubbing.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import DecimalSteps, { source as decimalStepsSource } from "../../examples/number-input/DecimalSteps.tsx?example"
import States, { source as statesSource } from "../../examples/number-input/States.tsx?example"
import WholeNumbers, { source as wholeNumbersSource } from "../../examples/number-input/WholeNumbers.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Number input",
  group: "Forms",
  order: 7,
  lead: "A number field with steppers and scrubbing.",
  uses: ["@ui-sdk/react/number-input"]
}

const PROPS = [
  { name: "value / defaultValue", type: "number | null", description: "null is an empty field." },
  {
    name: "onValueChange",
    type: "(value, details) => void",
    description: "Each valid keystroke and each step."
  },
  {
    name: "onValueCommit",
    type: "(value, details) => void",
    description: "Once the interaction ends. Save here."
  },
  {
    name: "min / max / step",
    type: "number",
    description: "Typed values clamp and snap on commit."
  },
  { name: "largeStep / smallStep", type: "number", description: "Shift and Alt steps." },
  {
    name: "format",
    type: "Intl.NumberFormatOptions",
    description: "How the value shows and parses."
  },
  { name: "unit", type: "string", description: "Text after the number; drag it to scrub." }
] as const

/**
 * Renders the Number input page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function NumberInputPage() {
  return (
    <>
      <Section title="Decimal steps">
        <Preview code={decimalStepsSource}>
          <DecimalSteps />
        </Preview>
      </Section>

      <Section title="Whole numbers">
        <Preview code={wholeNumbersSource}>
          <WholeNumbers />
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={statesSource}>
          <States />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
