/**
 * The button or link of one sidebar row, and the active pill that glides between rows.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { mergeProps, renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { m, useReducedMotion } from "motion/react"
import { type ComponentProps, createContext, type MouseEvent, type ReactNode, use, useCallback, useMemo } from "react"

import { CaretRightIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"
import { KitMotion } from "./lib/lazy-motion.tsx"
import { INSTANT, spring } from "./lib/motion.ts"
import { useSidebar } from "./lib/sidebar-state.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx"

/**
 * What a row's button needs from its item: whether it toggles a sub-list, and how to open the rail.
 *
 * @internal
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ItemState {
  readonly collapsible: boolean
  readonly expand: () => void
}

/**
 * Context that tells a menu button whether its item toggles a sub-list, and how to open the rail.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const ItemContext = createContext<ItemState>({ collapsible: false, expand: () => undefined })

const menuButton = cn(
  "peer/menu-button relative isolate flex w-full min-w-0 items-center gap-2 overflow-hidden text-left font-medium whitespace-nowrap text-text-secondary outline-none select-none",
  "transition-[color,background-color] duration-150 ease-out hover:duration-0 hover:bg-hover hover:text-fg focus-ring active:bg-pressed",
  "data-active:text-ink data-active:hover:bg-transparent",
  "disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
  "[&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-icon [&>svg]:transition-colors hover:[&>svg]:text-fg data-active:[&>svg]:text-current",
  "[&>span]:min-w-0 [&>span]:truncate [&>span]:transition-opacity [&>span]:duration-150 group-data-[collapsible=icon]/sidebar:[&>span]:opacity-0",
  "group-has-[[data-slot=sidebar-menu-badge]]/menu-item:pe-10 group-has-[[data-slot=sidebar-menu-action]]/menu-item:pe-9"
)

const MENU_SIZES = {
  sm: "h-7 rounded-md px-2 text-[13px]",
  // Phones get 44px rows, a comfortable touch target.
  md:
    "h-7 rounded-md px-2 text-[13px] group-data-[mobile]/sidebar:h-11 group-data-[mobile]/sidebar:rounded-md group-data-[mobile]/sidebar:text-base",
  lg: "h-12 rounded-md px-3 text-base [&>svg]:size-5"
} as const

/**
 * The background pill behind the active row. It shares a layout id across rows so it glides between them, and
 * jumps without animation under reduced motion.
 * @internal
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivePill({ pillId }: { readonly pillId: string }) {
  const reduced = useReducedMotion()

  return (
    <KitMotion>
      <m.span
        aria-hidden="true"
        layoutId={pillId}
        // Collapsing the rail or a group moves the button; only a change of active item should animate.
        layoutDependency={pillId}
        transition={reduced ? INSTANT : spring.layout}
        className="absolute inset-0 -z-10 rounded-[inherit] bg-selected"
      />
    </KitMotion>
  )
}

/**
 * The props of `SidebarMenuButton`.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarMenuButtonProps = Omit<ComponentProps<"button">, "children"> & {
  readonly children?: ReactNode
  /** Render a link instead, like `<Link to="/inbox" />`. It receives the button's props. */
  readonly render?: RenderProp
  /** The current page or view: ink text on a grey pill that glides between items. */
  readonly isActive?: boolean
  /** Shown beside the button in the icon rail, where its text is hidden. */
  readonly tooltip?: ReactNode
  readonly size?: keyof typeof MENU_SIZES
}

/**
 * The row's button or link: an icon, then the text in a `<span>`. The active item gets
 * `aria-current="page"`, and on phones pressing one closes the sheet.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarMenuButton({
  render,
  isActive = false,
  tooltip,
  size = "md",
  className,
  children,
  onClick,
  ...props
}: SidebarMenuButtonProps) {
  const { collapsed, isMobile, setOpenMobile, pillId } = useSidebar()
  const item = use(ItemContext)
  const press = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      onClick?.(event)
      if (isMobile && !item.collapsible && !event.defaultPrevented) setOpenMobile(false)
    },
    [isMobile, item.collapsible, onClick, setOpenMobile]
  )
  const own = useMemo(
    () => ({
      "data-slot": "sidebar-menu-button",
      "data-size": size,
      "data-active": isActive ? "" : undefined,
      "aria-current": isActive ? "page" : undefined,
      className: cn(menuButton, MENU_SIZES[size], className),
      onClick: press
    }),
    [className, isActive, press, render, size]
  )
  const content = useMemo(
    () => (
      <>
        {isActive ? <ActivePill pillId={pillId} /> : null}
        {children}
        {item.collapsible ?
          (
            <CaretRightIcon
              aria-hidden="true"
              className="ms-auto size-3! text-icon transition-[rotate,opacity] duration-150 ease-snappy group-data-open/menu-item:rotate-90 group-data-[collapsible=icon]/sidebar:opacity-0"
            />
          ) :
          null}
      </>
    ),
    [children, isActive, item.collapsible, pillId]
  )
  // The tooltip trigger's props (when there's a tooltip) merge in last, so it can find the button.
  const build = useCallback(
    (part: Record<string, unknown>) =>
      item.collapsible ?
        (
          <CollapsibleTrigger {...mergeProps(props, own, part)} {...(render ? { render } : {})}>
            {content}
          </CollapsibleTrigger>
        ) :
        renderElement(
          "button",
          { type: render ? undefined : "button", ...mergeProps(props, own, part), children: content },
          render
        ),
    [content, item.collapsible, own, props, render]
  )

  if (tooltip === undefined) return build({})

  return (
    <Tooltip disabled={!collapsed} type="label">
      <TooltipTrigger render={build} />
      <TooltipContent side="right" sideOffset={10}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  )
}
