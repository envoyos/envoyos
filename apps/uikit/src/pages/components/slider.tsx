import { useCallback, useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Slider } from "@envoyos/ui/slider"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Slider",
  group: "Forms",
  order: 14,
  lead: "Pick a number or range by dragging.",
  uses: ["@ui-sdk/react/slider", "web-haptics", "torph"]
}

const RANGE: Array<number> = [200, 800]
const RANGE_LABELS = ["Lowest price", "Highest price"] as const
const PRODUCT_PRICES = [49, 120, 180, 240, 310, 420, 499, 560, 640, 799, 880, 950] as const
const ORDER_TOTAL = 240
const MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const formatRate = (value: number) => `${(value * 100).toFixed(1)}%`
const formatPrice = (value: number) => `$${String(value)}`
const formatPercent = (value: number) => `${String(value)}%`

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

function TaxRate() {
  const [rate, setRate] = useState(0.02)
  const change = useCallback((next: number | Array<number>) => {
    setRate(Array.isArray(next) ? (next[0] ?? 0) : next)
  }, [])
  return (
    <Field className="max-w-80">
      <FieldLabel>
        Sales tax rate
        <TextMorph className="text-fg tabular-nums">{formatRate(rate)}</TextMorph>
      </FieldLabel>
      <Slider value={rate} onValueChange={change} min={0} max={0.1} step={0.005} formatValue={formatRate} />
      <FieldDescription>
        <TextMorph className="tabular-nums">
          {`${MONEY.format(ORDER_TOTAL * rate)} on a ${MONEY.format(ORDER_TOTAL)} order`}
        </TextMorph>
      </FieldDescription>
    </Field>
  )
}

function PriceRange() {
  const [range, setRange] = useState<Array<number>>(RANGE)
  const change = useCallback((next: number | Array<number>) => {
    setRange(Array.isArray(next) ? next : [next])
  }, [])
  const [low = 0, high = 0] = range
  const matching = PRODUCT_PRICES.filter((price) => price >= low && price <= high).length
  return (
    <Field className="max-w-80">
      <FieldLabel>
        Price range
        <TextMorph className="text-fg tabular-nums">{`${formatPrice(low)} to ${formatPrice(high)}`}</TextMorph>
      </FieldLabel>
      <Slider
        value={range}
        onValueChange={change}
        min={0}
        max={1000}
        step={50}
        formatValue={formatPrice}
        thumbLabels={RANGE_LABELS}
      />
      <FieldDescription>
        <TextMorph className="tabular-nums">
          {matching === 1 ? "1 product in range" : `${matching} products in range`}
        </TextMorph>
      </FieldDescription>
    </Field>
  )
}

function StorageShare() {
  const [value, setValue] = useState(70)
  const change = useCallback((next: number | Array<number>) => {
    setValue(Array.isArray(next) ? (next[0] ?? 0) : next)
  }, [])
  return (
    <Field className="max-w-80">
      <FieldLabel>
        Storage for backups
        <TextMorph className="text-fg tabular-nums">{formatPercent(value)}</TextMorph>
      </FieldLabel>
      <Slider
        value={value}
        onValueChange={change}
        min={0}
        max={100}
        step={5}
        formatValue={formatPercent}
      />
      <FieldDescription>
        <TextMorph className="tabular-nums">{`${value * 2} of 200 GB kept for backups`}</TextMorph>
      </FieldDescription>
    </Field>
  )
}

export default function SliderPage() {
  return (
    <>
      <Section title="Single">
        <Preview
          code={`<Slider value={rate} onValueChange={setRate} min={0} max={0.1} step={0.005} formatValue={formatRate} />`}
        >
          <TaxRate />
        </Preview>
      </Section>

      <Section title="Range">
        <Preview
          code={`<Slider value={range} onValueChange={setRange} min={0} max={1000} step={50} thumbLabels={["Lowest price", "Highest price"]} />`}
        >
          <PriceRange />
        </Preview>
      </Section>

      <Section title="Controlled">
        <Preview code={`<Slider value={value} onValueChange={setValue} />`}>
          <StorageShare />
        </Preview>
      </Section>

      <Section title="Disabled">
        <Preview code={`<Slider disabled defaultValue={40} />`}>
          <Field className="max-w-80" disabled>
            <FieldLabel>
              Video quality
              <span className="text-fg tabular-nums">40%</span>
            </FieldLabel>
            <Slider disabled defaultValue={40} />
            <FieldDescription>Set by your workspace admin.</FieldDescription>
          </Field>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
