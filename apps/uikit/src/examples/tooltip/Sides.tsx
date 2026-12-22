/**
 * Tooltip example: a tooltip on each side of its trigger, with an arrow.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

const SIDES = ["top", "right", "bottom", "left"] as const

/**
 * A tooltip on each side of its trigger, with an arrow.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Sides() {
  return SIDES.map((side) => (
    <Tooltip key={side}>
      <TooltipTrigger className={buttonVariants({ variant: "outline" })}>{side}</TooltipTrigger>
      <TooltipContent side={side} arrow>
        Opens {side}
      </TooltipContent>
    </Tooltip>
  ))
}
