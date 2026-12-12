import { type ComponentProps, createContext, type MouseEvent, type ReactNode, use, useCallback, useMemo } from "react"

import { Collapsible as CollapsibleRoot, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { mergeProps, renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { ChevronRightIcon } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"

import { cn } from "./lib/cn.ts"
import { spring } from "./lib/motion.ts"
import { INSTANT, useOpenState, useSidebar } from "./lib/sidebar-state.ts"
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx"

const GroupContext = createContext(false)

export type SidebarGroupProps = ComponentProps<"div"> & {
  /** The label becomes a button that shows and hides the group's content. */
  readonly collapsible?: boolean
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: (open: boolean) => void
}

/** A labelled section of the sidebar. In the rail, a collapsible group always shows its icons. */
export function SidebarGroup({
  collapsible = false,
  open,
  defaultOpen = true,
  onOpenChange,
  className,
  ...props
}: SidebarGroupProps) {
  const { collapsed } = useSidebar()
  const [expanded, setExpanded] = useOpenState(open, defaultOpen, onOpenChange)
  const classes = cn("relative flex min-w-0 flex-col pt-2", className)
  const renderGroup = useCallback(
    (part: Record<string, unknown>) => (
      <div {...mergeProps(part, props, { "data-slot": "sidebar-group", className: classes })} />
    ),
    [classes, props]
  )
  if (!collapsible) return <div {...props} data-slot="sidebar-group" className={classes} />
  return (
    <GroupContext value>
      <CollapsibleRoot open={collapsed || expanded} onOpenChange={setExpanded} render={renderGroup} />
    </GroupContext>
  )
}

const groupLabel = cn(
  "relative flex h-8 w-full shrink-0 items-center gap-2 rounded-[10px] px-3 text-left text-[11px] leading-none font-semibold tracking-[0.06em] whitespace-nowrap text-fg-subtle uppercase outline-none",
  "[&>span]:truncate [&>span]:transition-opacity [&>span]:duration-150 group-data-[collapsible=icon]/sidebar:[&>span]:opacity-0",
  // In the rail the words fade and a hairline keeps the sections apart.
  "after:absolute after:inset-x-3 after:top-1/2 after:h-px after:bg-hairline after:opacity-0 after:transition-opacity after:duration-150 group-data-[collapsible=icon]/sidebar:after:opacity-100"
)

/** Wrap the text in a `<span>` so it can fade out in the rail. */
export function SidebarGroupLabel({ className, children, ...props }: ComponentProps<"div">) {
  const collapsible = use(GroupContext)
  const { collapsed } = useSidebar()
  if (!collapsible) {
    return (
      <div {...props} data-slot="sidebar-group-label" className={cn(groupLabel, className)}>
        {children}
      </div>
    )
  }
  return (
    <CollapsibleTrigger
      disabled={collapsed}
      data-slot="sidebar-group-label"
      className={cn(
        groupLabel,
        "group/group-label transition-colors duration-150 hover:text-fg focus-ring disabled:pointer-events-none",
        className
      )}
    >
      {children}
      <ChevronRightIcon
        aria-hidden="true"
        strokeWidth={2.5}
        className="ms-auto size-3.5 shrink-0 transition-[rotate,opacity] duration-300 ease-snappy group-data-open/group-label:rotate-90 group-data-[collapsible=icon]/sidebar:opacity-0"
      />
    </CollapsibleTrigger>
  )
}

/** A small icon button at the end of a group's label, like "New project". Give it an `aria-label`. */
export function SidebarGroupAction({ className, type = "button", ...props }: ComponentProps<"button">) {
  return (
    <button
      {...props}
      type={type}
      data-slot="sidebar-group-action"
      className={cn(
        "absolute top-3 right-1 grid size-6 place-items-center rounded-sm text-icon outline-none transition-[background-color,color,scale] duration-150 hover:bg-hover hover:text-ink focus-ring active:scale-90 group-data-[collapsible=icon]/sidebar:hidden [&>svg]:size-4",
        className
      )}
    />
  )
}

const panel =
  "h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-300 ease-snappy starting:h-0 starting:opacity-0 ending:h-0 ending:opacity-0 ending:duration-200 motion-reduce:transition-none"

export function SidebarGroupContent({ className, children, ...props }: ComponentProps<"div">) {
  const collapsible = use(GroupContext)
  if (!collapsible) {
    return (
      <div {...props} data-slot="sidebar-group-content" className={cn("w-full", className)}>
        {children}
      </div>
    )
  }
  return (
    <CollapsiblePanel className={panel}>
      <div {...props} data-slot="sidebar-group-content" className={cn("w-full", className)}>
        {children}
      </div>
    </CollapsiblePanel>
  )
}

export function SidebarMenu({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      {...props}
      data-slot="sidebar-menu"
      className={cn("flex w-full min-w-0 flex-col gap-0.5", className)}
    />
  )
}

interface ItemState {
  readonly collapsible: boolean
  readonly expand: () => void
}

const ItemContext = createContext<ItemState>({ collapsible: false, expand: () => undefined })

export type SidebarMenuItemProps = ComponentProps<"li"> & {
  /** The item's button shows and hides its `SidebarMenuSub`, with a chevron. */
  readonly collapsible?: boolean
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: (open: boolean) => void
}

/**
 * One row of the menu. A collapsible item hides its sub-items in the rail; pressing it there
 * expands the sidebar with the item open.
 */
export function SidebarMenuItem({
  collapsible = false,
  open,
  defaultOpen = false,
  onOpenChange,
  className,
  ...props
}: SidebarMenuItemProps) {
  const { collapsed, setOpen } = useSidebar()
  const [expanded, setExpanded] = useOpenState(open, defaultOpen, onOpenChange)
  const expand = useCallback(() => setOpen(true), [setOpen])
  const change = useCallback(
    (next: boolean) => {
      if (collapsed) expand()
      setExpanded(next)
    },
    [collapsed, expand, setExpanded]
  )
  const state = useMemo(() => ({ collapsible, expand }), [collapsible, expand])
  const classes = cn("group/menu-item relative", className)
  const renderItem = useCallback(
    (part: Record<string, unknown>) => (
      <li {...mergeProps(part, props, { "data-slot": "sidebar-menu-item", className: classes })} />
    ),
    [classes, props]
  )

  if (!collapsible) return <li {...props} data-slot="sidebar-menu-item" className={classes} />
  return (
    <ItemContext value={state}>
      <CollapsibleRoot open={!collapsed && expanded} onOpenChange={change} render={renderItem} />
    </ItemContext>
  )
}

const menuButton = cn(
  "peer/menu-button relative isolate flex w-full min-w-0 items-center gap-3 overflow-hidden text-left font-medium whitespace-nowrap text-fg-muted outline-none select-none",
  "transition-[color,background-color] duration-150 ease-out hover:bg-hover hover:text-fg focus-ring active:bg-pressed",
  "data-active:text-accent-700 data-active:hover:bg-transparent dark:data-active:text-accent",
  "disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
  "[&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-icon [&>svg]:transition-colors hover:[&>svg]:text-fg data-active:[&>svg]:text-current",
  "[&>span]:min-w-0 [&>span]:truncate [&>span]:transition-opacity [&>span]:duration-150 group-data-[collapsible=icon]/sidebar:[&>span]:opacity-0",
  "group-has-[[data-slot=sidebar-menu-badge]]/menu-item:pe-10 group-has-[[data-slot=sidebar-menu-action]]/menu-item:pe-9"
)

const MENU_SIZES = {
  sm: "h-8 rounded-[10px] px-3 text-sm",
  // Phones get 44px rows, a comfortable touch target.
  md:
    "h-9 rounded-[10px] px-3 text-[15px] group-data-[mobile]/sidebar:h-11 group-data-[mobile]/sidebar:rounded-md group-data-[mobile]/sidebar:text-base",
  lg: "h-12 rounded-md px-3 text-base [&>svg]:size-5"
} as const

function ActivePill({ pillId }: { readonly pillId: string }) {
  const reduced = useReducedMotion()
  return (
    <motion.span
      aria-hidden="true"
      layoutId={pillId}
      // Collapsing the rail or a group moves the button; only a change of active item should animate.
      layoutDependency={pillId}
      transition={reduced ? INSTANT : spring.layout}
      className="absolute inset-0 -z-10 rounded-[inherit] bg-accent-100"
    />
  )
}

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
 * The row's button or link: an icon, then the text in a `<span>`. Active items get
 * `aria-current="page"` when they render a link, and on phones pressing one closes the sheet.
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
      "aria-current": isActive && render ? "page" : undefined,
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
            <ChevronRightIcon
              aria-hidden="true"
              strokeWidth={2.25}
              className="ms-auto size-3.5! text-icon transition-[rotate,opacity] duration-300 ease-snappy group-data-open/menu-item:rotate-90 group-data-[collapsible=icon]/sidebar:opacity-0"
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

export type SidebarMenuActionProps = ComponentProps<"button"> & {
  /** Only show it while the row is hovered or focused. Touch screens always show it. */
  readonly showOnHover?: boolean
}

/** An icon button at the end of a row, like a "⋯" menu. Give it an `aria-label`. */
export function SidebarMenuAction({
  showOnHover = false,
  className,
  type = "button",
  ...props
}: SidebarMenuActionProps) {
  return (
    <button
      {...props}
      type={type}
      data-slot="sidebar-menu-action"
      className={cn(
        "absolute top-1 right-1 group-data-[mobile]/sidebar:top-2 grid size-7 place-items-center rounded-sm text-icon outline-none transition-[background-color,color,opacity,scale] duration-150",
        "hover:bg-hover hover:text-ink focus-ring active:scale-90 [&>svg]:size-4",
        "peer-data-[size=sm]/menu-button:top-0.5 peer-data-[size=lg]/menu-button:top-2.5 group-data-[collapsible=icon]/sidebar:hidden",
        showOnHover &&
          "pointer-fine:opacity-0 group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 data-open:opacity-100",
        className
      )}
    />
  )
}

export type SidebarMenuBadgeProps = ComponentProps<"span"> & {
  /** `"count"` is quiet; `"accent"` draws the eye, for unread items. */
  readonly variant?: "count" | "accent"
}

export function SidebarMenuBadge({ variant = "count", className, ...props }: SidebarMenuBadgeProps) {
  return (
    <span
      {...props}
      data-slot="sidebar-menu-badge"
      className={cn(
        "pointer-events-none absolute top-2 group-data-[mobile]/sidebar:top-3 right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[12px] font-medium tabular select-none",
        "peer-data-[size=sm]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-3.5 group-has-[[data-slot=sidebar-menu-action]]/menu-item:right-9 group-data-[collapsible=icon]/sidebar:hidden",
        variant === "accent" ? "bg-accent-solid text-white" : "text-fg-subtle",
        className
      )}
    />
  )
}

/** A loading row: an icon square and a bar of varying width. */
export function SidebarMenuSkeleton({
  showIcon = true,
  width = "62%",
  className,
  ...props
}: ComponentProps<"div"> & { readonly showIcon?: boolean; readonly width?: string }) {
  const bar = useMemo(() => ({ width }), [width])
  return (
    <div
      {...props}
      aria-hidden="true"
      data-slot="sidebar-menu-skeleton"
      className={cn("flex h-9 items-center gap-3 px-3", className)}
    >
      {showIcon ? <span className="size-4 shrink-0 animate-pulse rounded-[5px] bg-field-2" /> : null}
      <span
        style={bar}
        className="h-3 animate-pulse rounded-full bg-field-2 group-data-[collapsible=icon]/sidebar:hidden"
      />
    </div>
  )
}

const subList =
  "ms-[19.5px] flex min-w-0 flex-col gap-0.5 py-1 ps-2.5 shadow-[inset_1px_0_0_var(--color-border)] rtl:shadow-[inset_-1px_0_0_var(--color-border)] group-data-[collapsible=icon]/sidebar:hidden"

/** The nested list under an item. Inside a collapsible item it opens and closes with it. */
export function SidebarMenuSub({ className, ...props }: ComponentProps<"ul">) {
  const item = use(ItemContext)
  const list = <ul {...props} data-slot="sidebar-menu-sub" className={cn(subList, className)} />
  return item.collapsible ? <CollapsiblePanel className={panel}>{list}</CollapsiblePanel> : list
}

export function SidebarMenuSubItem({ className, ...props }: ComponentProps<"li">) {
  return <li {...props} data-slot="sidebar-menu-sub-item" className={cn("relative", className)} />
}

export type SidebarMenuSubButtonProps = Omit<ComponentProps<"a">, "children"> & {
  readonly children?: ReactNode
  /** Render your router's link, like `<Link to="/settings/billing" />`. */
  readonly render?: RenderProp
  readonly isActive?: boolean
  readonly size?: "sm" | "md"
}

/** A sub-item's link. Shares the active pill with the menu buttons, so it glides across levels. */
export function SidebarMenuSubButton({
  render,
  isActive = false,
  size = "md",
  className,
  children,
  onClick,
  ...props
}: SidebarMenuSubButtonProps) {
  const { isMobile, setOpenMobile, pillId } = useSidebar()
  const press = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event)
      if (isMobile && !event.defaultPrevented) setOpenMobile(false)
    },
    [isMobile, onClick, setOpenMobile]
  )
  const own = {
    "data-slot": "sidebar-menu-sub-button",
    "data-active": isActive ? "" : undefined,
    "aria-current": isActive ? "page" : undefined,
    onClick: press,
    className: cn(
      "relative isolate flex w-full min-w-0 items-center gap-2.5 rounded-[10px] px-2.5 font-medium whitespace-nowrap text-fg-muted outline-none select-none",
      "transition-[color,background-color] duration-150 ease-out hover:bg-hover hover:text-fg focus-ring active:bg-pressed",
      "data-active:text-accent-700 data-active:hover:bg-transparent dark:data-active:text-accent [&>span]:truncate [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-icon data-active:[&>svg]:text-current",
      size === "sm"
        ? "h-7 text-[13px] group-data-[mobile]/sidebar:h-9"
        : "h-8 text-sm group-data-[mobile]/sidebar:h-10 group-data-[mobile]/sidebar:text-[15px]",
      className
    )
  }
  return renderElement(
    "a",
    {
      ...mergeProps(props, own),
      children: (
        <>
          {isActive ? <ActivePill pillId={pillId} /> : null}
          {children}
        </>
      )
    },
    render
  )
}
