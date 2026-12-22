/**
 * The DataTable's keyboard shortcuts and which table owns them when several share a page.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useHotkey } from "@tanstack/react-hotkeys"
import { type RefObject, useEffect, useState } from "react"

/** Controls that handle Escape themselves. */
const ESCAPE_OWNERS = "input, textarea, select, [contenteditable], [role=menu], [role=listbox], [role=dialog]"

/**
 * Whether this table owns the shortcuts: it holds focus, or nothing does and the pointer is over it. A
 * focused table keeps them even when the pointer moves over another table.
 */
function useShortcutOwner(root: RefObject<HTMLElement | null>): boolean {
  const [active, setActive] = useState(false)

  useEffect(() => {
    const element = root.current
    if (!element) {
      return undefined
    }
    const update = () => {
      const focused = document.activeElement?.closest("[data-shortcut-table]")
      setActive(focused ? focused === element : element.matches(":hover"))
    }
    update()
    document.addEventListener("focusin", update)
    document.addEventListener("focusout", update)
    element.addEventListener("pointerenter", update)
    element.addEventListener("pointerleave", update)

    return () => {
      document.removeEventListener("focusin", update)
      document.removeEventListener("focusout", update)
      element.removeEventListener("pointerenter", update)
      element.removeEventListener("pointerleave", update)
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

  useHotkey("/", () => search.current?.focus(), { enabled: active && searchable, conflictBehavior: "allow" })
  useHotkey("J", () => move(1), { enabled: active, conflictBehavior: "allow" })
  useHotkey("K", () => move(-1), { enabled: active, conflictBehavior: "allow" })
  useHotkey("X", toggleFocused, { enabled: active, conflictBehavior: "allow" })
  // Escape is live while the table is only hovered, so decide from where it was pressed: the search
  // clears itself, the table clears the selection, and a field or popup elsewhere keeps both.
  useHotkey(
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
    { enabled: active, ignoreInputs: false, ignoreDefaultPrevented: true, conflictBehavior: "allow" }
  )
}
