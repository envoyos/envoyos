/**
 * Slider example: a sales tax rate that shows the tax on a sample order.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Slider } from "@envoyos/ui/slider"
import { TextMorph } from "@envoyos/ui/text-morph"

const ORDER_TOTAL = 240

const MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

const formatRate = (value: number) => `${(value * 100).toFixed(1)}%`

/**
 * A sales tax rate that shows the tax on a sample order.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function TaxRate() {
  const [rate, setRate] = useState(0.02)

  const change = (next: number | Array<number>) => {
    setRate(Array.isArray(next) ? (next[0] ?? 0) : next)
  }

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
