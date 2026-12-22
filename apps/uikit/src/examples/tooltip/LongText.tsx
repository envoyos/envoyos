/**
 * Tooltip example: a tooltip that explains, rather than repeats, its trigger.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

/**
 * A tooltip that explains, rather than repeats, its trigger.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongText() {
  return (
    <Tooltip>
      <TooltipTrigger className={buttonVariants({ variant: "secondary" })}>Why archived?</TooltipTrigger>
      <TooltipContent arrow>
        Projects archive after 90 days without activity. Restore one any time from settings.
      </TooltipContent>
    </Tooltip>
  )
}
