import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Controlled, { source as controlledSource } from "../../examples/slider/Controlled.tsx?example"
import Disabled, { source as disabledSource } from "../../examples/slider/Disabled.tsx?example"
import PriceRange, { source as priceRangeSource } from "../../examples/slider/PriceRange.tsx?example"
import TaxRate, { source as taxRateSource } from "../../examples/slider/TaxRate.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Slider",
  group: "Forms",
  order: 15,
  lead: "Pick a number or range by dragging.",
  uses: ["@ui-sdk/react/slider", "web-haptics"]
}

const PROPS = [
  {
    name: "value / defaultValue",
    type: "number | number[]",
    description: "One number per thumb; two make a range."
  },
  { name: "onValueChange", type: "(value, details) => void", description: "Every step of a drag." },
  {
    name: "onValueCommit",
    type: "(value, details) => void",
    description: "When the drag ends; also a selection haptic."
  },
  { name: "min / max / step / largeStep", type: "number", description: "Bounds and increments." },
  { name: "formatValue", type: "(value: number) => string", description: "What the bubble shows." },
  {
    name: "thumbLabels",
    type: "readonly string[]",
    description: "Accessible names, one per thumb. Defaults to Value, or Start and End for a range."
  }
] as const

export default function SliderPage() {
  return (
    <>
      <Section title="Single">
        <Preview code={taxRateSource}>
          <TaxRate />
        </Preview>
      </Section>

      <Section title="Range">
        <Preview code={priceRangeSource}>
          <PriceRange />
        </Preview>
      </Section>

      <Section title="Controlled">
        <Preview code={controlledSource}>
          <Controlled />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview code={disabledSource}>
          <Disabled />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
