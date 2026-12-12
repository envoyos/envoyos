import { useCallback, useState } from "react"

import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { NumberInput } from "@envoyos/tide-ui/number-input"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Number input",
  group: "Forms",
  order: 7,
  lead: "A number field with steppers and scrubbing.",
  uses: ["@ui-sdk/react/number-input", "torph"]
}

// The unit is part of the format, so it reads with the number ("2.50 hr") instead of beside the stepper.
const HOURS = {
  style: "unit",
  unit: "hour",
  maximumFractionDigits: 2,
  minimumFractionDigits: 2
} as const
const HOURS_FORMAT = new Intl.NumberFormat(undefined, HOURS)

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

function FocusTime() {
  const [hours, setHours] = useState<number | null>(0.75)
  const change = useCallback((value: number | null) => setHours(value), [])
  const total = HOURS_FORMAT.format((hours ?? 0) * 7)
  return (
    <Field className="max-w-80">
      <FieldLabel>Focus time a day</FieldLabel>
      <NumberInput
        value={hours}
        onValueChange={change}
        min={0}
        max={4}
        step={0.25}
        largeStep={1}
        format={HOURS}
        aria-label="Focus time a day"
      />
      <FieldDescription>
        That's <TextMorph className="font-medium text-fg tabular-nums">{total}</TextMorph> of focused work a week
      </FieldDescription>
    </Field>
  )
}

const SEAT_PRICE = 12
const MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

function Seats() {
  const [seats, setSeats] = useState<number | null>(3)
  const change = useCallback((value: number | null) => setSeats(value), [])
  const count = seats ?? 0
  return (
    <Field className="max-w-72">
      <FieldLabel>
        Seats
        <span className="font-normal text-fg-subtle">{MONEY.format(SEAT_PRICE)} each</span>
      </FieldLabel>
      <NumberInput value={seats} onValueChange={change} min={1} max={10} aria-label="Seats" />
      <FieldDescription>
        <TextMorph className="font-medium text-fg tabular-nums">{MONEY.format(count * SEAT_PRICE)}</TextMorph>{" "}
        a month for {count === 1 ? "1 person" : `${count} people`}. Up to 10 on Team.
      </FieldDescription>
    </Field>
  )
}

export default function NumberInputPage() {
  return (
    <>
      <Section title="Decimal steps">
        <Preview
          code={`<NumberInput\n  defaultValue={0.75}\n  min={0}\n  step={0.25}\n  format={{ style: "unit", unit: "hour", minimumFractionDigits: 2 }}\n/>`}
        >
          <FocusTime />
        </Preview>
      </Section>

      <Section title="Whole numbers">
        <Preview code={`<NumberInput value={seats} onValueChange={setSeats} min={1} max={10} />`}>
          <Seats />
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={`<NumberInput disabled defaultValue={0} />`}>
          <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel>At the minimum</FieldLabel>
              <NumberInput defaultValue={1} min={1} max={10} aria-label="At the minimum" />
            </Field>
            <Field>
              <FieldLabel>Empty</FieldLabel>
              <NumberInput defaultValue={null} placeholder="0" aria-label="Empty count" />
            </Field>
            <Field invalid>
              <FieldLabel>Invalid</FieldLabel>
              <NumberInput defaultValue={40} aria-label="Invalid count" />
              <FieldError>Pick 30 or fewer</FieldError>
            </Field>
            <Field disabled>
              <FieldLabel>Disabled</FieldLabel>
              <NumberInput disabled defaultValue={0} aria-label="Disabled count" />
            </Field>
            <Field>
              <FieldLabel>Huge number</FieldLabel>
              <NumberInput defaultValue={1284903117} unit="USD" aria-label="Huge number" />
            </Field>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
