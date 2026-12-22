/**
 * The sidebar's menu: items, actions, badges, loading rows and nested sub-menus.
 * @stability unstable
 * @since 0.0.1
 */
import { Collapsible as CollapsibleRoot, CollapsiblePanel } from "@ui-sdk/react/collapsible"
import { mergeProps, renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { type ComponentProps, type MouseEvent, type ReactNode, use, useCallback, useMemo } from "react"

import { cn } from "./lib/cn.ts"
import { useOpenState, useSidebar } from "./lib/sidebar-state.ts"
import { panel } from "./sidebar-group.tsx"
import { ActivePill, ItemContext } from "./sidebar-menu-button.tsx"

export {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  type SidebarGroupProps
} from "./sidebar-group.tsx"
export { SidebarMenuButton, type SidebarMenuButtonProps } from "./sidebar-menu-button.tsx"

/**
 * The list that holds the sidebar's items.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarMenu({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      {...props}
      data-slot="sidebar-menu"
      className={cn("flex w-full min-w-0 flex-col gap-0.5", className)}
    />
  )
}

/**
 * Props for `SidebarMenuItem`. Set `collapsible` to let the item show and hide a `SidebarMenuSub`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
 * @stability unstable
 * @category components
 * @since 0.0.1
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

/**
 * Props for `SidebarMenuAction`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarMenuActionProps = ComponentProps<"button"> & {
  /** Only show it while the row is hovered or focused. Touch screens always show it. */
  readonly showOnHover?: boolean
}

/**
 * An icon button at the end of a row, like a "⋯" menu. Give it an `aria-label`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
        "hover:bg-hover hover:text-ink focus-ring [&>svg]:size-4",
        "peer-data-[size=sm]/menu-button:top-0.5 peer-data-[size=lg]/menu-button:top-2.5 group-data-[collapsible=icon]/sidebar:hidden",
        showOnHover &&
          "pointer-fine:opacity-0 group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 data-open:opacity-100",
        className
      )}
    />
  )
}

/**
 * Props for `SidebarMenuBadge`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarMenuBadgeProps = ComponentProps<"span"> & {
  /** `"count"` is quiet; `"accent"` draws the eye, for unread items. */
  readonly variant?: "count" | "accent"
}

/**
 * A small count at the end of a row. It ignores pointer events and is hidden in the icon rail.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * A loading row: an icon square and a bar of varying width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
      {showIcon ? <span className="size-4 shrink-0 animate-pulse rounded-[5px] bg-selected" /> : null}
      <span
        style={bar}
        className="h-3 animate-pulse rounded-full bg-selected group-data-[collapsible=icon]/sidebar:hidden"
      />
    </div>
  )
}

const subList =
  "ms-[19.5px] flex min-w-0 flex-col gap-0.5 py-1 ps-2.5 shadow-[inset_1px_0_0_var(--color-border)] rtl:shadow-[inset_-1px_0_0_var(--color-border)] group-data-[collapsible=icon]/sidebar:hidden"

/**
 * The nested list under an item. Inside a collapsible item it opens and closes with it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarMenuSub({ className, ...props }: ComponentProps<"ul">) {
  const item = use(ItemContext)
  const list = <ul {...props} data-slot="sidebar-menu-sub" className={cn(subList, className)} />

  return item.collapsible ? <CollapsiblePanel className={panel}>{list}</CollapsiblePanel> : list
}

/**
 * One entry in a `SidebarMenuSub`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarMenuSubItem({ className, ...props }: ComponentProps<"li">) {
  return <li {...props} data-slot="sidebar-menu-sub-item" className={cn("relative", className)} />
}

/**
 * Props for `SidebarMenuSubButton`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarMenuSubButtonProps = Omit<ComponentProps<"a">, "children"> & {
  readonly children?: ReactNode
  /** Render your router's link, like `<Link to="/settings/billing" />`. */
  readonly render?: RenderProp
  readonly isActive?: boolean
  readonly size?: "sm" | "md"
}

/**
 * A sub-item's link. Shares the active pill with the menu buttons, so it glides across levels.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
      "relative isolate flex w-full min-w-0 items-center gap-2 rounded-md px-2 font-medium whitespace-nowrap text-text-secondary outline-none select-none",
      "transition-[color,background-color] duration-150 ease-out hover:duration-0 hover:bg-hover hover:text-fg focus-ring active:bg-pressed",
      "data-active:text-ink data-active:hover:bg-transparent [&>span]:truncate [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-icon data-active:[&>svg]:text-current",
      size === "sm"
        ? "h-7 text-[13px] group-data-[mobile]/sidebar:h-9"
        : "h-7 text-[13px] group-data-[mobile]/sidebar:h-10 group-data-[mobile]/sidebar:text-[15px]",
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
