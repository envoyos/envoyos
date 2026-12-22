/**
 * State shared by the sidebar's parts: open or closed (persisted), phone or desktop, and the context that carries them.
 * @stability unstable
 * @since 0.0.1
 */
import { createContext, use, useCallback, useState } from "react"

import { useMediaQuery } from "./media-query.ts"

// Matches Tailwind's `md`: below it the sidebar is an off-canvas sheet.
const MOBILE_QUERY = "(max-width: 767px)"

/**
 * Whether the viewport is below `md`, where the sidebar becomes a sheet.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export const useMobile = () => useMediaQuery(MOBILE_QUERY)

/**
 * Reads the persisted open state from `localStorage` under `key`. It returns `fallback` for a null key, a missing entry or blocked storage.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function readStored(key: string | null, fallback: boolean): boolean {
  if (key === null) return fallback

  try {
    const stored = localStorage.getItem(key)

    return stored === null ? fallback : stored === "expanded"
  } catch {
    // Blocked storage (private mode, sandboxed previews) only loses persistence.
    return fallback
  }
}

/**
 * Persists the open state to `localStorage` under `key`. It does nothing for a null key or blocked storage.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function writeStored(key: string | null, open: boolean): void {
  if (key === null) return
  try {
    localStorage.setItem(key, open ? "expanded" : "collapsed")
  } catch {
    // As above: the sidebar still works for this page.
  }
}

/**
 * Open state for a group or item: controlled when `open` is passed, otherwise its own.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useOpenState(
  open: boolean | undefined,
  defaultOpen: boolean,
  onOpenChange: ((open: boolean) => void) | undefined
) {
  const [own, setOwn] = useState(defaultOpen)
  const set = useCallback(
    (next: boolean) => {
      setOwn(next)
      onOpenChange?.(next)
    },
    [onOpenChange]
  )

  return [open ?? own, set] as const
}

/**
 * What `useSidebar` returns: desktop and phone open state, whether the rail is collapsed, and a toggle.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SidebarContextValue {
  /** Desktop: expanded (`true`) or the icon rail (`false`). */
  readonly open: boolean
  readonly setOpen: (open: boolean) => void
  /** Phones: whether the off-canvas sheet is showing. */
  readonly openMobile: boolean
  readonly setOpenMobile: (open: boolean) => void
  readonly isMobile: boolean
  /** The desktop icon rail is showing. Always `false` on phones, where the sheet is full width. */
  readonly collapsed: boolean
  /** Toggles the rail on desktop and the sheet on phones, like ⌘B. */
  readonly toggle: () => void
  /** Shared by every active pill in this sidebar, so the pill glides between items. */
  readonly pillId: string
  /** ⌘B / Ctrl+B toggles the sidebar, so the trigger names it in its tooltip. */
  readonly shortcut: boolean
}

/**
 * Carries `SidebarContextValue` from the sidebar provider to its parts. It is `null` outside one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const SidebarContext = createContext<SidebarContextValue | null>(null)

/**
 * Reads the sidebar's state. It throws outside a `SidebarProvider`.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSidebar(): SidebarContextValue {
  const context = use(SidebarContext)
  if (!context) throw new Error("useSidebar must be used inside a SidebarProvider")

  return context
}
