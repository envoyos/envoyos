/**
 * The Meter page of the UI kit catalog. A reading inside a known range.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Bare, { source as bareSource } from "../../examples/meter/Bare.tsx?example"
import Changing, { source as changingSource } from "../../examples/meter/Changing.tsx?example"
import Thresholds, { source as thresholdsSource } from "../../examples/meter/Thresholds.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Meter",
  group: "Feedback",
  order: 5,
  lead: "A reading inside a known range.",
  uses: ["@ui-sdk/react/meter"]
}

const PROPS = [
  { name: "value", type: "number", description: "The reading." },
  { name: "min / max", type: "number", default: "0 / 100", description: "The range." },
  { name: "label", type: "ReactNode", description: "Visible name." },
  {
    name: "showValue",
    type: "boolean",
    default: "true",
    description: "Formatted value on the right."
  },
  {
    name: "warnAt / dangerAt",
    type: "number",
    default: "0.75 / 0.9",
    description: "Fractions of the range where the color changes."
  },
  {
    name: "format",
    type: "Intl.NumberFormatOptions | (value) => string",
    description: "How the value reads."
  }
] as const

/**
 * Renders the Meter page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function MeterPage() {
  return (
    <>
      <Section title="Thresholds">
        <Preview height="lg" code={thresholdsSource}>
          <Thresholds />
        </Preview>
      </Section>

      <Section title="Changing">
        <Preview code={changingSource}>
          <Changing />
        </Preview>
      </Section>

      <Section title="Bare" lead="Name it with aria-label.">
        <Preview code={bareSource}>
          <Bare />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
