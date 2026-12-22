/**
 * The sidebar provider: it holds the open state, persists it, binds the toggle shortcut and lays the page out as
 * sidebar and inset.
 * @stability unstable
 * @since 0.0.1
 */
import { useHotkey } from "@tanstack/react-hotkeys"
import { type ComponentProps, type CSSProperties, useCallback, useId, useMemo, useState } from "react"

import { cn } from "./lib/cn.ts"
import { readStored, SidebarContext, type SidebarContextValue, useMobile, writeStored } from "./lib/sidebar-state.ts"

/**
 * Props for `SidebarProvider`. `defaultOpen` and `shortcut` default to `true`, `width` to 244px and `railWidth` to
 * 64px. `storageKey` defaults to `null`, so the state is not stored.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarProviderProps = ComponentProps<"div"> & {
  /** Desktop expanded state, controlled. */
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: (open: boolean) => void
  /** Where the desktop state persists in `localStorage`; `null` turns persistence off. */
  readonly storageKey?: string | null
  /** ⌘B / Ctrl+B toggles the sidebar. */
  readonly shortcut?: boolean
  /** Expanded width; any CSS length. */
  readonly width?: string
  /** Icon rail width; any CSS length. */
  readonly railWidth?: string
  /**
   * Lay out inside the parent box instead of the viewport, for a sidebar inside a panel or a demo.
   * The panel is then absolutely positioned and the wrapper fills its parent.
   */
  readonly contained?: boolean
}

/**
 * Holds the sidebar's state and lays the page out as sidebar + inset. Wrap the whole app in it so
 * `SidebarTrigger` and `useSidebar` work anywhere.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarProvider({
  open: openProp,
  defaultOpen = true,
  onOpenChange,
  storageKey = null,
  shortcut = true,
  width = "244px",
  railWidth = "64px",
  contained = false,
  className,
  style,
  children,
  ...props
}: SidebarProviderProps) {
  const isMobile = useMobile()
  const [stored, setStored] = useState(() => readStored(storageKey, defaultOpen))
  const [openMobile, setOpenMobile] = useState(false)
  const pillId = useId()
  const open = openProp ?? stored

  const setOpen = useCallback(
    (next: boolean) => {
      setStored(next)
      writeStored(storageKey, next)
      onOpenChange?.(next)
    },
    [onOpenChange, storageKey]
  )
  const toggle = useCallback(() => {
    if (isMobile) setOpenMobile((value) => !value)
    else setOpen(!open)
  }, [isMobile, open, setOpen])

  // Registering nothing (rather than a disabled binding) lets several providers share a page. Fields and
  // rich-text editors keep Mod+B, where it means bold.
  useHotkey(shortcut ? "Mod+B" : undefined, toggle, { ignoreInputs: true })

  const value = useMemo<SidebarContextValue>(
    () => ({
      open,
      setOpen,
      openMobile,
      setOpenMobile,
      isMobile,
      collapsed: !open && !isMobile,
      toggle,
      pillId,
      shortcut
    }),
    [isMobile, open, openMobile, pillId, setOpen, shortcut, toggle]
  )
  const sizes = useMemo(
    () => ({ "--sidebar-width": width, "--sidebar-rail-width": railWidth, ...style }) as CSSProperties,
    [railWidth, style, width]
  )

  return (
    <SidebarContext value={value}>
      <div
        {...props}
        data-slot="sidebar-wrapper"
        data-contained={contained ? "" : undefined}
        style={sizes}
        className={cn(
          "group/sidebar-wrapper flex w-full bg-sidebar",
          contained ? "relative isolate h-full min-h-0 overflow-hidden" : "min-h-dvh",
          className
        )}
      >
        {children}
      </div>
    </SidebarContext>
  )
}
