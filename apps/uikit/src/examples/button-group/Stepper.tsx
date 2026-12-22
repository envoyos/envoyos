/**
 * Button group example: a seat stepper with a value cell between its buttons.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ButtonGroup, ButtonGroupText } from "@envoyos/ui/button-group"
import { MinusIcon, PlusIcon } from "@envoyos/ui/icons"

const SEAT_PRICE = 12

const MIN_SEATS = 1

const MAX_SEATS = 20

/**
 * A seat stepper with a value cell between its buttons.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Stepper() {
  const [seats, setSeats] = useState(3)

  return (
    <div className="flex flex-col items-center gap-2">
      <ButtonGroup aria-label="Seats">
        <Button
          variant="soft"
          size="icon"
          aria-label="Remove a seat"
          onClick={() => setSeats((count) => Math.max(MIN_SEATS, count - 1))}
          disabled={seats <= MIN_SEATS}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
        <ButtonGroupText className="min-w-[88px] justify-center tabular" aria-live="polite">
          {seats} {seats === 1 ? "seat" : "seats"}
        </ButtonGroupText>
        <Button
          variant="soft"
          size="icon"
          aria-label="Add a seat"
          onClick={() => setSeats((count) => Math.min(MAX_SEATS, count + 1))}
          disabled={seats >= MAX_SEATS}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
      </ButtonGroup>
      <span className="text-[13px] text-fg-muted tabular">
        ${seats * SEAT_PRICE} a month, ${SEAT_PRICE} per seat
      </span>
    </div>
  )
}
