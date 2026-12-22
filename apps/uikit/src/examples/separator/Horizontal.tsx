/**
 * Separator example: a horizontal rule between a profile and its activity.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { CircleCheckIcon } from "@envoyos/ui/icons"
import { Separator } from "@envoyos/ui/separator"

/**
 * A horizontal rule between a profile and its activity.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Horizontal() {
  return (
    <div className="flex w-full max-w-[360px] flex-col gap-4 rounded-xl bg-bg p-5 shadow-card dark:bg-bg-2">
      <div className="flex items-center gap-3">
        <Avatar name="Mira Okafor" />
        <span className="flex flex-col">
          <span className="font-semibold">Mira Okafor</span>
          <span className="text-sm text-fg-muted">Designer</span>
        </span>
      </div>
      <Separator />
      <span className="flex items-center gap-2 text-fg-muted">
        <CircleCheckIcon aria-hidden="true" className="size-4 text-icon" />
        24 tasks completed today
      </span>
    </div>
  )
}
