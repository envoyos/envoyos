/**
 * Slider example: a controlled share of storage, shown in gigabytes.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Slider } from "@envoyos/ui/slider"
import { TextMorph } from "@envoyos/ui/text-morph"

const TOTAL_GB = 200

const formatPercent = (value: number) => `${String(value)}%`

/**
 * A controlled share of storage, shown in gigabytes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Controlled() {
  const [value, setValue] = useState(70)

  const change = (next: number | Array<number>) => {
    setValue(Array.isArray(next) ? (next[0] ?? 0) : next)
  }

  return (
    <Field className="max-w-80">
      <FieldLabel>
        Storage for backups
        <TextMorph className="text-fg tabular-nums">{formatPercent(value)}</TextMorph>
      </FieldLabel>
      <Slider value={value} onValueChange={change} min={0} max={100} step={5} formatValue={formatPercent} />
      <FieldDescription>
        <TextMorph className="tabular-nums">
          {`${(value / 100) * TOTAL_GB} of ${TOTAL_GB} GB kept for backups`}
        </TextMorph>
      </FieldDescription>
    </Field>
  )
}
