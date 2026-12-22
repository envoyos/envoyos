/**
 * Popover example: an info button whose popover opens above it with an arrow.
 * @stability unstable
 * @since 0.0.1
 */
import { InfoIcon } from "@envoyos/ui/icons"
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@envoyos/ui/popover"

/**
 * An info button whose popover opens above it with an arrow.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function WithArrow() {
  return (
    <Popover>
      <PopoverTrigger size="icon" variant="soft" aria-label="About roles">
        <InfoIcon aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent arrow side="top" className="w-[240px]">
        <PopoverTitle>Roles</PopoverTitle>
        <PopoverDescription>
          Admins manage billing and members. Editors change projects. Viewers can only read.
        </PopoverDescription>
      </PopoverContent>
    </Popover>
  )
}
