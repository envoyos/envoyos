import { useCallback, useState } from "react"

import { Checkbox } from "@envoyos/tide-ui/checkbox"
import { Label } from "@envoyos/tide-ui/label"
import { Slider } from "@envoyos/tide-ui/slider"
import { Switch } from "@envoyos/tide-ui/switch"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Label",
  group: "Forms",
  order: 5,
  lead: "Names a control and focuses it when pressed.",
  uses: ["@ui-sdk/react/label", "torph"]
}

const PROPS = [
  {
    name: "htmlFor",
    type: "string",
    description: "The id of the control it names, when it doesn't wrap it."
  },
  { name: "children", type: "ReactNode", description: "Text, and optionally the control itself." }
] as const

const formatBudget = (value: number) => `$${value}`

function Budget() {
  const [budget, setBudget] = useState(120)
  const change = useCallback((next: number | Array<number>) => {
    setBudget(Array.isArray(next) ? (next[0] ?? 0) : next)
  }, [])
  return (
    <div className="flex w-full max-w-80 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor="label-budget" className="text-sm text-fg-muted">
          Monthly budget
        </Label>
        <TextMorph className="text-sm font-medium text-fg tabular-nums">{`${formatBudget(budget)} a month`}</TextMorph>
      </div>
      <Slider
        id="label-budget"
        value={budget}
        onValueChange={change}
        min={0}
        max={500}
        step={10}
        formatValue={formatBudget}
      />
      <p className="text-[13px] text-fg-subtle">We email you at 80% and pause spending at the limit.</p>
    </div>
  )
}

export default function LabelPage() {
  return (
    <>
      <Section title="Wrapping a control">
        <Preview code={`<Label>\n  <Checkbox defaultChecked />\n  Email me product updates\n</Label>`}>
          <div className="flex flex-col gap-4">
            <Label>
              <Checkbox defaultChecked />
              Email me product updates
            </Label>
            <Label>
              <Switch />
              Pause notifications
            </Label>
            <Label>
              <Checkbox disabled defaultChecked />
              Locked while a payment is pending
            </Label>
            <Label>
              <Switch disabled />
              Disabled switch
            </Label>
          </div>
        </Preview>
      </Section>

      <Section title="By id" lead="For controls a native label can't reach.">
        <Preview
          code={`<Label htmlFor="budget">Monthly budget</Label>\n<Slider id="budget" value={budget} onValueChange={setBudget} … />`}
        >
          <Budget />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
