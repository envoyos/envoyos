/**
 * The menu at the end of each list row, shared by every feature.
 * @stability unstable
 * @since 0.0.1
 */
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon } from "@envoyos/ui/icons"
import type { ReactNode } from "react"

/**
 * The row's menu button and its items.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        bare
        aria-label={"Actions for " + label}
        className="focus-ring inline-grid size-6 place-items-center rounded-md text-fg-muted hover:bg-selected hover:text-fg"
      >
        <EllipsisIcon size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}
