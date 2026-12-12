// State shared by the sidebar's parts: open/closed (persisted), phone vs desktop, and the context.
import { createContext, use, useCallback, useState } from "react"

// Matches Tailwind's `md`: below it the sidebar is an off-canvas sheet.
const MOBILE_QUERY = "(max-width: 767px)"
export const INSTANT = { duration: 0 } as const

export function subscribeMobile(listener: () => void): () => void {
  const media = matchMedia(MOBILE_QUERY)
  media.addEventListener("change", listener)
  return () => media.removeEventListener("change", listener)
}

export const mobileSnapshot = () => matchMedia(MOBILE_QUERY).matches
export const serverSnapshot = () => false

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

export function writeStored(key: string | null, open: boolean): void {
  if (key === null) return
  try {
    localStorage.setItem(key, open ? "expanded" : "collapsed")
  } catch {
    // As above: the sidebar still works for this page.
  }
}

/** Open state for a group or item: controlled when `open` is passed, otherwise its own. */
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
}

export const SidebarContext = createContext<SidebarContextValue | null>(null)

export function useSidebar(): SidebarContextValue {
  const context = use(SidebarContext)
  if (!context) throw new Error("useSidebar must be used inside a SidebarProvider")
  return context
}
