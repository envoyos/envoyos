/**
 * Collapsible sidebar layout: provider, panel, inset, trigger and parts. Collapses to an icon rail or out of view on
 * desktop and becomes a sheet on phones, loaded only there.
 * @stability unstable
 * @since 0.0.1
 */
import { mergeProps } from "@ui-sdk/react/primitive"
import {
  type ComponentProps,
  type CSSProperties,
  lazy,
  type PointerEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useRef,
  useState
} from "react"

import { Button, type ButtonProps } from "./button.tsx"
import { PanelLeftIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { useSidebar } from "./lib/sidebar-state.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx"

export { type SidebarContextValue, useSidebar } from "./lib/sidebar-state.ts"
export * from "./sidebar-menu.tsx"
export { SidebarProvider, type SidebarProviderProps } from "./sidebar-provider.tsx"
export {
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarSearch,
  type SidebarSearchProps,
  SidebarSeparator
} from "./sidebar-sections.tsx"

// Phones get the drawer in its own chunk, so a desktop page never loads the drawer and its gestures.
const SidebarSheet = lazy(() => import("./sidebar-sheet.tsx").then(({ SidebarSheet }) => ({ default: SidebarSheet })))

// Pointer travel, in pixels, past which pressing the edge drags the sidebar instead of toggling it.
const DRAG_SLOP = 3

/** The pixel width of a CSS length such as `var(--sidebar-width)`, resolved inside `parent`. */
function measure(parent: Element, length: string): number {
  const probe = document.createElement("div")
  probe.style.cssText = "position:absolute;visibility:hidden;height:0;width:" + length
  parent.append(probe)
  const width = probe.getBoundingClientRect().width
  probe.remove()

  return width
}

/**
 * Props for `Sidebar`. `side` defaults to `left` and `collapsible` to `icon`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarProps = ComponentProps<"nav"> & {
  readonly side?: "left" | "right"
  /**
   * `"icon"` collapses to a rail of icons, `"offcanvas"` hides the sidebar completely and `"none"` keeps it expanded on
   * desktop. In the first two the edge toggles the sidebar on a click and follows the pointer when dragged.
   */
  readonly collapsible?: "icon" | "offcanvas" | "none"
  /** Names the navigation landmark, and the off-canvas sheet on phones, for screen readers. */
  readonly label?: string
}

/**
 * The panel itself, a `nav` landmark. On desktop it sits beside the inset and collapses to an icon rail or out of
 * view; dragging its edge resizes it live and settles open or closed at the halfway point. Below `md` it becomes an
 * off-canvas sheet that slides in from its side.
 * @stability unstable
 * @category components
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
  const { isMobile, collapsed, setOpen, toggle } = useSidebar()
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{ readonly x: number; readonly from: number; readonly closed: number; readonly open: number }>(
    undefined
  )
  // Set once a press moves past the slop, so the click that ends the drag does not toggle as well.
  const dragged = useRef(false)
  const [dragWidth, setDragWidth] = useState<number>()

  const widthAt = useCallback(
    (x: number) => {
      const start = drag.current
      if (!start) return undefined

      const width = start.from + (side === "left" ? x - start.x : start.x - x)

      return Math.min(start.open, Math.max(start.closed, width))
    },
    [side]
  )
  const press = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      dragged.current = false
      if (!event.isPrimary || event.button !== 0 || !root.current) return

      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      const open = measure(root.current, "var(--sidebar-width)")
      const closed = collapsible === "icon" ? measure(root.current, "var(--sidebar-rail-width)") : 0
      drag.current = { x: event.clientX, from: collapsed ? closed : open, closed, open }
    },
    [collapsed, collapsible]
  )
  const move = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      const start = drag.current
      if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return
      if (!dragged.current && Math.abs(event.clientX - start.x) <= DRAG_SLOP) return

      dragged.current = true
      setDragWidth(widthAt(event.clientX))
    },
    [widthAt]
  )
  const release = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      const start = drag.current
      const width = widthAt(event.clientX)
      drag.current = undefined
      if (!start || width === undefined || !dragged.current) return

      setOpen(width >= (start.closed + start.open) / 2)
      setDragWidth(undefined)
    },
    [setOpen, widthAt]
  )
  const cancel = useCallback(() => {
    drag.current = undefined
    setDragWidth(undefined)
  }, [])
  const click = useCallback(() => {
    if (dragged.current) dragged.current = false
    else toggle()
  }, [toggle])

  if (isMobile) {
    return (
      <Suspense fallback={null}>
        <SidebarSheet {...props} side={side} label={label} className={className}>
          {children}
        </SidebarSheet>
      </Suspense>
    )
  }

  const dragging = dragWidth !== undefined
  // While dragging, the panel shows expanded at the pointer's width, whatever state it started from.
  const state = collapsed && collapsible !== "none" && !dragging ? "collapsed" : "expanded"
  const width = cn(
    "w-(--sidebar-width) transition-[width] duration-300 ease-snappy motion-reduce:transition-none",
    "group-data-[collapsible=icon]/sidebar:w-(--sidebar-rail-width) group-data-[collapsible=offcanvas]/sidebar:w-0",
    "group-data-[dragging]/sidebar:w-(--sidebar-drag-width) group-data-[dragging]/sidebar:transition-none"
  )

  return (
    <div
      ref={root}
      data-slot="sidebar-root"
      data-state={state}
      data-collapsible={state === "collapsed" ? collapsible : undefined}
      data-dragging={dragging ? "" : undefined}
      data-side={side}
      style={dragging ? ({ "--sidebar-drag-width": dragWidth + "px" } as CSSProperties) : undefined}
      className={cn("group/sidebar hidden shrink-0 text-fg md:block", side === "right" && "order-last")}
    >
      {/* Holds the sidebar's width in the page flow while the panel itself stays fixed. */}
      <div aria-hidden="true" className={cn("h-full", width)} />
      <div
        className={cn(
          "fixed inset-y-0 z-30 flex group-data-[contained]/sidebar-wrapper:absolute bg-sidebar",
          width,
          side === "left" ? "left-0" : "right-0"
        )}
      >
        {/* Clips an off-canvas sidebar from its outer edge, so its content slides rather than squeezes. */}
        <div className={cn("flex h-full w-full overflow-hidden", side === "left" ? "justify-end" : "justify-start")}>
          <nav
            aria-label={label}
            {...props}
            data-slot="sidebar"
            className={cn(
              "flex min-h-0 w-full flex-col overflow-hidden",
              collapsible === "offcanvas" &&
                "w-(--sidebar-width) shrink-0 transition-[visibility] duration-300 group-data-[collapsible=offcanvas]/sidebar:invisible",
              className
            )}
          >
            {children}
          </nav>
        </div>
        {collapsible === "none" ?
          null :
          (
            <button
              type="button"
              tabIndex={-1}
              aria-label={labels.toggleSidebar ?? "Toggle sidebar"}
              data-slot="sidebar-edge"
              onClick={click}
              onPointerDown={press}
              onPointerMove={move}
              onPointerUp={release}
              onLostPointerCapture={cancel}
              className={cn(
                "absolute inset-y-0 z-10 w-3 touch-none outline-none select-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-transparent after:transition-colors hover:after:bg-border group-data-[dragging]/sidebar:after:bg-border",
                side === "left" ?
                  "-right-1.5 cursor-w-resize group-data-[state=collapsed]/sidebar:cursor-e-resize" :
                  "-left-1.5 cursor-e-resize group-data-[state=collapsed]/sidebar:cursor-w-resize"
              )}
            />
          )}
      </div>
    </div>
  )
}

/**
 * Props for `SidebarTrigger`. The default icon is a panel glyph.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarTriggerProps = Omit<ButtonProps, "children"> & { readonly children?: ReactNode }

/**
 * Toggles the rail on desktop and opens the sheet on phones. Its tooltip shows ⌘B when the provider's shortcut is on.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarTrigger({
  variant = "ghost",
  size = "icon-sm",
  onClick,
  children,
  ...props
}: SidebarTriggerProps) {
  const { toggle, isMobile, open, openMobile, shortcut } = useSidebar()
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
    <Tooltip {...(shortcut ? { shortcut: "mod+b" } : {})} disabled={isMobile}>
      <TooltipTrigger render={renderButton} />
      <TooltipContent showShortcut={shortcut}>{labels.toggleSidebar ?? "Toggle sidebar"}</TooltipContent>
    </Tooltip>
  )
}
