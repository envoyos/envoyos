/**
 * Collapsible sidebar layout: provider, panel, inset, trigger and parts. Collapses to an icon rail on desktop and
 * becomes a sheet on phones.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useState
} from "react"
import { flushSync } from "react-dom"

import { useHotkey } from "@tanstack/react-hotkeys"
import { mergeProps } from "@ui-sdk/react/primitive"
import { motion } from "motion/react"
import { PanelLeftIcon, SearchIcon } from "./icons.tsx"

import { Button, type ButtonProps } from "./button.tsx"
import { Drawer, DrawerContent, DrawerTitle } from "./drawer.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import {
  readStored,
  SidebarContext,
  type SidebarContextValue,
  useMobile,
  useSidebar,
  writeStored
} from "./lib/sidebar-state.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx"

export { type SidebarContextValue, useSidebar } from "./lib/sidebar-state.ts"
export * from "./sidebar-menu.tsx"

/**
 * Props for `SidebarProvider`. `defaultOpen` and `shortcut` default to `true`, `width` to 244px and `railWidth` to
 * 64px. `storageKey` defaults to `null`, so the state is not stored.
 * @category components
 * @stability unstable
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
 * @category components
 * @stability unstable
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
      pillId
    }),
    [isMobile, open, openMobile, pillId, setOpen, toggle]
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

/**
 * Props for `Sidebar`. `side` defaults to `left` and `collapsible` to `icon`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type SidebarProps = ComponentProps<"nav"> & {
  readonly side?: "left" | "right"
  /** `"icon"` collapses to a rail of icons; `"none"` keeps it expanded on desktop. */
  readonly collapsible?: "icon" | "none"
  /** Names the navigation landmark, and the off-canvas sheet on phones, for screen readers. */
  readonly label?: string
}

/**
 * The panel itself, a `nav` landmark. On desktop it sits beside the inset and collapses to an icon
 * rail; below `md` it becomes an off-canvas sheet that slides in from its side.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Sidebar({
  side = "left",
  collapsible = "icon",
  label: ownLabel,
  className,
  children,
  ...props
}: SidebarProps) {
  const labels = useUiLabels()
  const label = ownLabel ?? labels.navigation ?? "Navigation"
  const { isMobile, openMobile, setOpenMobile, collapsed, toggle } = useSidebar()
  const changeMobile = useCallback((next: boolean) => setOpenMobile(next), [setOpenMobile])

  if (isMobile) {
    return (
      <Drawer side={side} open={openMobile} onOpenChange={changeMobile}>
        <DrawerContent
          grip={false}
          className="data-[side=left]:w-[min(300px,86vw)] data-[side=right]:w-[min(300px,86vw)]"
        >
          <DrawerTitle className="sr-only">{label}</DrawerTitle>
          <nav
            aria-label={label}
            {...props}
            data-slot="sidebar"
            data-state="expanded"
            data-mobile=""
            className={cn(
              "group/sidebar flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-fg",
              className
            )}
          >
            {children}
          </nav>
        </DrawerContent>
      </Drawer>
    )
  }

  const state = collapsed && collapsible === "icon" ? "collapsed" : "expanded"
  return (
    <div
      data-slot="sidebar-root"
      data-state={state}
      data-collapsible={state === "collapsed" ? "icon" : undefined}
      data-side={side}
      className={cn("group/sidebar hidden shrink-0 text-fg md:block", side === "right" && "order-last")}
    >
      {/* Holds the sidebar's width in the page flow while the panel itself stays fixed. */}
      <div
        aria-hidden="true"
        className="h-full w-(--sidebar-width) transition-[width] duration-300 ease-snappy group-data-[collapsible=icon]/sidebar:w-(--sidebar-rail-width) motion-reduce:transition-none"
      />
      <div
        className={cn(
          "fixed inset-y-0 z-30 flex w-(--sidebar-width) group-data-[contained]/sidebar-wrapper:absolute bg-sidebar transition-[width] duration-300 ease-snappy group-data-[collapsible=icon]/sidebar:w-(--sidebar-rail-width) motion-reduce:transition-none",
          side === "left" ?
            "left-0" :
            "right-0"
        )}
      >
        <nav
          aria-label={label}
          {...props}
          data-slot="sidebar"
          className={cn("flex min-h-0 w-full flex-col overflow-hidden", className)}
        >
          {children}
        </nav>
        {collapsible === "icon" ?
          (
            <button
              type="button"
              tabIndex={-1}
              aria-label={labels.toggleSidebar ?? "Toggle sidebar"}
              onClick={toggle}
              className={cn(
                "absolute inset-y-0 z-10 w-3 outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-transparent after:transition-colors hover:after:bg-border",
                side === "left" ?
                  "-right-1.5 cursor-w-resize group-data-[collapsible=icon]/sidebar:cursor-e-resize" :
                  "-left-1.5 cursor-e-resize group-data-[collapsible=icon]/sidebar:cursor-w-resize"
              )}
            />
          ) :
          null}
      </div>
    </div>
  )
}

/**
 * The page beside the sidebar.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarInset({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      {...props}
      data-slot="sidebar-inset"
      className={cn("relative flex min-w-0 flex-1 flex-col bg-bg", className)}
    />
  )
}

/**
 * Props for `SidebarTrigger`. The default icon is a panel glyph.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type SidebarTriggerProps = Omit<ButtonProps, "children"> & { readonly children?: ReactNode }

/**
 * Toggles the rail on desktop and opens the sheet on phones. Shows ⌘B in its tooltip.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarTrigger({
  variant = "ghost",
  size = "icon-sm",
  onClick,
  children,
  ...props
}: SidebarTriggerProps) {
  const { toggle, isMobile, open, openMobile } = useSidebar()
  const labels = useUiLabels()
  const press = useCallback<NonNullable<ButtonProps["onClick"]>>(
    (event, details) => {
      onClick?.(event, details)
      toggle()
    },
    [onClick, toggle]
  )
  const expanded = isMobile ? openMobile : open
  const renderButton = useCallback(
    (part: Record<string, unknown>) => (
      <Button
        aria-label={labels.toggleSidebar ?? "Toggle sidebar"}
        variant={variant}
        size={size}
        haptic="selection"
        {...mergeProps(part, props, { "aria-expanded": expanded, onClick: press })}
      >
        {children ?? <PanelLeftIcon aria-hidden="true" />}
      </Button>
    ),
    [children, expanded, labels, press, props, size, variant]
  )
  return (
    <Tooltip shortcut="mod+b" disabled={isMobile}>
      <TooltipTrigger render={renderButton} />
      <TooltipContent showShortcut>{labels.toggleSidebar ?? "Toggle sidebar"}</TooltipContent>
    </Tooltip>
  )
}

/**
 * Top section of a sidebar. It does not scroll.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      data-slot="sidebar-header"
      className={cn("flex shrink-0 flex-col gap-2 p-3", className)}
    />
  )
}

/**
 * Bottom section of a sidebar, pinned below the content and set off by a hairline.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      data-slot="sidebar-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-col gap-2 p-3 shadow-[inset_0_1px_0_var(--color-hairline)]",
        className
      )}
    />
  )
}

/**
 * The scrolling middle. It tells motion it scrolls, so the active pill measures correctly.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarContent({
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart" | "style">) {
  return (
    <motion.div
      {...props}
      layoutScroll
      data-slot="sidebar-content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-6",
        className
      )}
    >
      {children}
    </motion.div>
  )
}

/**
 * A divider between groups in a sidebar.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarSeparator({ className, ...props }: ComponentProps<"hr">) {
  return (
    <hr
      {...props}
      data-slot="sidebar-separator"
      className={cn("mx-3 my-1 h-px shrink-0 border-0 bg-hairline", className)}
    />
  )
}

/**
 * Props for `SidebarSearch`. `end` shows a hint such as a shortcut and hides in the rail.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type SidebarSearchProps = Omit<ComponentProps<"input">, "size"> & {
  /** A hint at the end of the field, like a `Kbd`. Hidden in the rail. */
  readonly end?: ReactNode
}

/**
 * A search field for filtering the sidebar. In the icon rail it shrinks to its icon; focusing it
 * there expands the sidebar first, so you can type straight away.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function SidebarSearch({
  className,
  end,
  onFocus,
  placeholder,
  "aria-label": ariaLabel,
  ...props
}: SidebarSearchProps) {
  const labels = useUiLabels()
  const { collapsed, setOpen } = useSidebar()
  const focus = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      onFocus?.(event)
      // Commit the expanded layout before the caret shows, so typing never happens in the rail.
      if (collapsed) flushSync(() => setOpen(true))
    },
    [collapsed, onFocus, setOpen]
  )
  return (
    <label
      data-slot="sidebar-search"
      className={cn(
        "flex h-9 w-full shrink-0 cursor-text items-center gap-3 overflow-hidden rounded-sm bg-field px-3 text-sm shadow-hairline text-fg group-data-[mobile]/sidebar:h-11 group-data-[mobile]/sidebar:rounded-md group-data-[mobile]/sidebar:text-base",
        "transition-[background-color,box-shadow] duration-150 ease-out hover:bg-field-2/60",
        "focus-within:bg-bg focus-within:shadow-[inset_0_0_0_1px_var(--color-border),var(--shadow-focus)] focus-within:hover:bg-bg",
        className
      )}
    >
      <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
      <input
        {...props}
        type="search"
        placeholder={placeholder ?? labels.search ?? "Search"}
        aria-label={ariaLabel ?? labels.search ?? "Search"}
        onFocus={focus}
        className="min-w-0 flex-1 bg-transparent tracking-[-0.011em] outline-none placeholder:text-fg-subtle group-data-[collapsible=icon]/sidebar:opacity-0 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {end ? <span className="shrink-0 group-data-[collapsible=icon]/sidebar:hidden">{end}</span> : null}
    </label>
  )
}
