/**
 * The menu at the end of each list row.
 * @stability unstable
 * @since 0.0.1
 */
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon } from "@envoyos/ui/icons"
import { createContext, type ReactNode, use } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { actions, labels } from "../../../lib/recordActions.ts"
import { type Entry, title } from "../../../lib/records.ts"

/**
 * A screen that binds its own writes provides the menu for each of its rows. The row is the record the list shows,
 * so the screen finds its typed record by ID.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const RowActionsContext = createContext<((row: Entry) => ReactNode) | undefined>(undefined)

/**
 * The screen's own menu when it provides one, otherwise the shared actions for the page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RowActions({ row }: { row: Entry }) {
  const screen = useScreen()
  const custom = use(RowActionsContext)

  if (custom) return custom(row)

  const available = actions(screen.view.page, row)
  if (!available.length) return null

  return (
    <RowMenu label={title(row)}>
      {available.map((action) => (
        <DropdownMenuItem key={action} onSelect={() => screen.act(action, row)}>{labels[action]}</DropdownMenuItem>
      ))}
    </RowMenu>
  )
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
