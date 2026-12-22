/**
 * The menu at the end of each list row.
 * @stability unstable
 * @since 0.0.1
 */
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon } from "@envoyos/ui/icons"
import { createContext, type ReactNode, use } from "react"

import type { DisplayRecord } from "../../../lib/displayRecord.ts"

/**
 * A screen that binds its own writes provides the menu for each of its rows. The row is the record the list shows,
 * so the screen finds its typed record by ID.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const RowActionsContext = createContext<((row: DisplayRecord) => ReactNode) | undefined>(undefined)

/**
 * The screen's menu for `row`, or nothing when the screen provides none.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RowActions({ row }: { row: DisplayRecord }) {
  const menu = use(RowActionsContext)

  return menu?.(row) ?? null
}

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
