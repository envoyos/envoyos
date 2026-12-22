/**
 * Popover example: a popover that opens when the pointer rests on its trigger and holds an action.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { MessageSquareIcon } from "@envoyos/ui/icons"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger
} from "@envoyos/ui/popover"
import { toast } from "@envoyos/ui/toast"

const OWNER = { name: "Ana Silva", role: "Owner" }

/**
 * A popover that opens when the pointer rests on its trigger and holds an action.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function OpenOnHover() {
  return (
    <Popover openOnHover delay={300}>
      <PopoverTrigger variant="ghost">
        <Avatar size="xs" name={OWNER.name} />
        Hover for the owner
      </PopoverTrigger>
      <PopoverContent side="right" className="w-[260px]">
        <div className="flex items-center gap-3">
          <Avatar name={OWNER.name} />
          <div className="min-w-0">
            <PopoverTitle>{OWNER.name}</PopoverTitle>
            <PopoverDescription>{OWNER.role}, online now</PopoverDescription>
          </div>
        </div>
        <p className="mt-3 text-sm text-fg-muted">Owns Website and Mobile app. Usually replies within an hour.</p>
        <PopoverClose className="mt-3 w-full" onClick={() => toast(`Opened a message to ${OWNER.name}`)}>
          <MessageSquareIcon aria-hidden="true" />
          Send a message
        </PopoverClose>
      </PopoverContent>
    </Popover>
  )
}
