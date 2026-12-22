/**
 * A labelled section of the sidebar, which can show and hide its content.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Collapsible as CollapsibleRoot, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { mergeProps } from "@ui-sdk/react/primitive"
import { type ComponentProps, createContext, use, useCallback } from "react"

import { CaretRightIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"
import { useOpenState, useSidebar } from "./lib/sidebar-state.ts"

const GroupContext = createContext(false)

/**
 * The props of `SidebarGroup`.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SidebarGroupProps = ComponentProps<"div"> & {
  /** The label becomes a button that shows and hides the group's content. */
  readonly collapsible?: boolean
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: (open: boolean) => void
}

/**
 * A labelled section of the sidebar. In the rail, a collapsible group always shows its icons.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
  "relative flex h-8 w-full shrink-0 items-center gap-2 rounded-sm px-3 text-left text-xs leading-none font-medium whitespace-nowrap text-fg-subtle outline-none",
  "[&>span]:truncate [&>span]:transition-opacity [&>span]:duration-150 group-data-[collapsible=icon]/sidebar:[&>span]:opacity-0",
  // In the rail the words fade and a hairline keeps the sections apart.
  "after:absolute after:inset-x-3 after:top-1/2 after:h-px after:bg-hairline after:opacity-0 after:transition-opacity after:duration-150 group-data-[collapsible=icon]/sidebar:after:opacity-100"
)

/**
 * Wrap the text in a `<span>` so it can fade out in the rail.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
      <CaretRightIcon
        aria-hidden="true"
        className="-ms-1 size-3 shrink-0 transition-[rotate,opacity] duration-150 ease-snappy group-data-open/group-label:rotate-90 group-data-[collapsible=icon]/sidebar:opacity-0"
      />
    </CollapsibleTrigger>
  )
}

/**
 * A small icon button at the end of a group's label, like "New project". Give it an `aria-label`.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SidebarGroupAction({ className, type = "button", ...props }: ComponentProps<"button">) {
  return (
    <button
      {...props}
      type={type}
      data-slot="sidebar-group-action"
      className={cn(
        "absolute top-3 right-1 grid size-6 place-items-center rounded-sm text-icon outline-none transition-[background-color,color,scale] duration-150 hover:bg-hover hover:text-ink focus-ring group-data-[collapsible=icon]/sidebar:hidden [&>svg]:size-4",
        className
      )}
    />
  )
}

/**
 * The open and close motion of a group's content and an item's sub-list.
 *
 * @internal
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const panel =
  "h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-150 ease-snappy starting:h-0 starting:opacity-0 ending:h-0 ending:opacity-0 ending:duration-200 motion-reduce:transition-none"

/**
 * The body of a group. In a collapsible group it opens and closes with the label.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
