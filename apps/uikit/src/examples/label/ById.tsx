/**
 * Label example: a label that names a slider by id, because it sits apart from the control.
 * @stability unstable
 * @since 0.0.1
 */
import { useId, useState } from "react"

import { Label } from "@envoyos/ui/label"
import { Slider } from "@envoyos/ui/slider"
import { TextMorph } from "@envoyos/ui/text-morph"

const dollars = (value: number) => `$${value}`

/**
 * A label that names a slider by id, because it sits apart from the control.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function ById() {
  const id = useId()
  const [budget, setBudget] = useState(120)

  return (
    <div className="flex w-full max-w-80 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id} className="text-sm text-fg-muted">
          Monthly budget
        </Label>
        <TextMorph className="text-sm font-medium text-fg tabular-nums">{`${dollars(budget)} a month`}</TextMorph>
      </div>
      <Slider
        id={id}
        value={budget}
        onValueChange={(next) => setBudget(Array.isArray(next) ? (next[0] ?? 0) : next)}
        min={0}
        max={500}
        step={10}
        formatValue={dollars}
      />
      <p className="text-[13px] text-fg-subtle">We email you at 80% and pause spending at the limit.</p>
    </div>
  )
}
