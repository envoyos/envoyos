/**
 * Tooltip example: a tooltip that shows its keyboard shortcut, formatted for the reader's platform.
 * @stability unstable
 * @since 0.0.1
 */
import { buttonVariants } from "@envoyos/ui/button"
import { SearchIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

/**
 * A tooltip that shows its keyboard shortcut, formatted for the reader's platform.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Shortcut() {
  return (
    <Tooltip shortcut="mod+k">
      <TooltipTrigger
        className={buttonVariants({ variant: "soft", size: "icon" })}
        aria-label="Search"
        onClick={() => toast("Opened search")}
      >
        <SearchIcon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent showShortcut>Search</TooltipContent>
    </Tooltip>
  )
}
