/**
 * Slider example: a price range with two thumbs that counts the products inside it.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { Slider } from "@envoyos/ui/slider"
import { TextMorph } from "@envoyos/ui/text-morph"

const PRICES = [49, 120, 180, 240, 310, 420, 499, 560, 640, 799, 880, 950] as const

const THUMB_LABELS = ["Lowest price", "Highest price"] as const

const formatPrice = (value: number) => `$${String(value)}`

/**
 * A price range with two thumbs that counts the products inside it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function PriceRange() {
  const [range, setRange] = useState<Array<number>>([200, 800])

  const change = (next: number | Array<number>) => {
    setRange(Array.isArray(next) ? next : [next])
  }

  const [low = 0, high = 0] = range
  const matching = PRICES.filter((price) => price >= low && price <= high).length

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
        thumbLabels={THUMB_LABELS}
      />
      <FieldDescription>
        <TextMorph className="tabular-nums">
          {matching === 1 ? "1 product in range" : `${matching} products in range`}
        </TextMorph>
      </FieldDescription>
    </Field>
  )
}
