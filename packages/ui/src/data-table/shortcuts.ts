/**
 * The DataTable's keyboard shortcuts and which table owns them when several share a page.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type RefObject, useEffect, useState } from "react"

import { useShortcut } from "../lib/shortcut.ts"

/** Controls that handle Escape themselves. */
const ESCAPE_OWNERS = "input, textarea, select, [contenteditable], [role=menu], [role=listbox], [role=dialog]"

/**
 * Whether this table owns the shortcuts: focus is inside it. Hover alone never turns them on, because single
 * letter keys that fire without focus reach a table the user never chose (WCAG 2.1.4).
 */
function useShortcutOwner(root: RefObject<HTMLElement | null>): boolean {
  const [active, setActive] = useState(false)

  useEffect(() => {
    const element = root.current
    if (!element) {
      return undefined
    }
    const update = () => setActive(document.activeElement?.closest("[data-shortcut-table]") === element)
    update()
    document.addEventListener("focusin", update)
    document.addEventListener("focusout", update)

    return () => {
      document.removeEventListener("focusin", update)
      document.removeEventListener("focusout", update)
    }
  }, [root])

  return active
}

/**
 * / searches, J and K move between rows, X selects the focused row, and Escape clears the search from
 * the search field and the selection from the table. The root needs `data-shortcut-table`.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useTableShortcuts({
  root,
  search,
  searchable,
  move,
  toggleFocused,
  clearSearch,
  clearSelection
}: {
  readonly root: RefObject<HTMLElement | null>
  readonly search: RefObject<HTMLInputElement | null>
  readonly searchable: boolean
  readonly move: (step: number) => void
  readonly toggleFocused: () => void
  readonly clearSearch: () => void
  readonly clearSelection: () => void
}) {
  const active = useShortcutOwner(root)

  useShortcut("/", () => search.current?.focus(), { enabled: active && searchable })
  useShortcut("J", () => move(1), { enabled: active })
  useShortcut("K", () => move(-1), { enabled: active })
  useShortcut("X", toggleFocused, { enabled: active })
  // Decide from where Escape was pressed: the search clears itself, the table clears the selection, and a
  // field or popup keeps both.
  useShortcut(
    "Escape",
    (event) => {
      const target = event.target

      if (target === search.current) {
        clearSearch()

        return
      }

      const inside = target === document.body || (target instanceof Node && root.current?.contains(target))
      if (!inside) return
      if (target instanceof Element && target.closest(ESCAPE_OWNERS)) return

      clearSelection()
    },
    { enabled: active, ignoreInputs: false, ignoreDefaultPrevented: true }
  )
}
