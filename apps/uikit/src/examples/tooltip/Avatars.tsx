/**
 * Tooltip example: tooltips name the people in an avatar stack.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"

const PEOPLE = ["Ana Silva", "Tomás Reyes", "Mira Okafor", "Jonah Pierce"] as const

/**
 * Tooltips name the people in an avatar stack.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Avatars() {
  return (
    <div className="flex -space-x-2">
      {PEOPLE.map((name) => (
        <Tooltip key={name}>
          <TooltipTrigger className="rounded-full ring-2 ring-bg focus-ring" aria-label={name}>
            <Avatar name={name} />
          </TooltipTrigger>
          <TooltipContent>{name}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}
