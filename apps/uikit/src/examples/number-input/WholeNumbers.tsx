/**
 * Number input example: a seat count between limits, with the monthly price it adds up to.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldDescription, FieldLabel } from "@envoyos/ui/field"
import { NumberInput } from "@envoyos/ui/number-input"
import { TextMorph } from "@envoyos/ui/text-morph"

const SEAT_PRICE = 12

const MONEY = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

/**
 * A seat count between limits, with the monthly price it adds up to.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WholeNumbers() {
  const [seats, setSeats] = useState<number | null>(3)

  const count = seats ?? 0

  return (
    <Field className="max-w-72">
      <FieldLabel>
        Seats
        <span className="font-normal text-fg-subtle">{MONEY.format(SEAT_PRICE)} each</span>
      </FieldLabel>
      <NumberInput value={seats} onValueChange={(value) => setSeats(value)} min={1} max={10} />
      <FieldDescription>
        <TextMorph className="font-medium text-fg tabular-nums">{MONEY.format(count * SEAT_PRICE)}</TextMorph>{" "}
        a month for {count === 1 ? "1 person" : `${count} people`}. Up to 10 on Team.
      </FieldDescription>
    </Field>
  )
}
