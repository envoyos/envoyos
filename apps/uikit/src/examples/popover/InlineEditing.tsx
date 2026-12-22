/**
 * Popover example: the seat count of a plan, edited in place.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { UsersIcon } from "@envoyos/ui/icons"
import { NumberInput } from "@envoyos/ui/number-input"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger
} from "@envoyos/ui/popover"
import { toast } from "@envoyos/ui/toast"

const SEAT_PRICE = 12

/**
 * The seat count of a plan, edited in place.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function InlineEditing() {
  const [seats, setSeats] = useState(10)
  const [draft, setDraft] = useState<number | null>(seats)

  // Opening starts from the saved value, so a canceled edit never leaks into the next one.
  const reset = (open: boolean) => {
    if (open) setDraft(seats)
  }

  const save = () => {
    if (draft === null) return

    setSeats(draft)
    toast.success(`Plan updated to ${draft} seats`, { description: `$${draft * SEAT_PRICE} a month` })
  }

  return (
    <Popover onOpenChange={reset}>
      <PopoverTrigger variant="outline">
        <UsersIcon aria-hidden="true" />
        Plan: {seats} seats
      </PopoverTrigger>
      <PopoverContent className="w-[280px]">
        <PopoverTitle>Seats</PopoverTitle>
        <PopoverDescription>${SEAT_PRICE} per seat each month.</PopoverDescription>
        {/* min and max clamp a typed value when it's committed, so the draft is always in range or empty. */}
        <NumberInput
          value={draft}
          onValueChange={setDraft}
          min={1}
          max={500}
          unit="seats"
          aria-label="Seats"
          className="mt-3"
        />
        <div className="mt-3 flex gap-2">
          <PopoverClose variant="ghost" className="min-w-0 flex-1">
            Cancel
          </PopoverClose>
          <PopoverClose variant="primary" className="min-w-0 flex-1" disabled={draft === null} onClick={save}>
            Save
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
}
