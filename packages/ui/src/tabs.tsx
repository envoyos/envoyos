/**
 * Tabs: a list of tabs with a sliding indicator, and the panels they switch between.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Tabs as TabsRoot,
  TabsIndicator,
  TabsList as TabsListPrimitive,
  TabsPanel as TabsPanelPrimitive,
  TabsTab as TabsTabPrimitive
} from "@ui-sdk/react/tabs"
import { type ComponentProps, createContext, type ReactNode, use } from "react"

import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * How the tab list looks: `underline` draws a bar under the selected tab, and `pill` draws a rounded pill behind
 * it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type TabsVariant = "underline" | "pill"

const VariantContext = createContext<TabsVariant>("underline")

/**
 * The tabs root. It stacks the list above the panels.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Tabs({ className, ...props }: ClassNameProp<ComponentProps<typeof TabsRoot>>) {
  return <TabsRoot {...props} className={cn("flex min-w-0 max-w-full flex-col gap-5", className)} />
}

/**
 * Props for `TabsList`. `variant` defaults to `underline` and applies to every `TabsTab` inside.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type TabsListProps = ClassNameProp<Omit<ComponentProps<typeof TabsListPrimitive>, "children">> & {
  readonly variant?: TabsVariant
  readonly children?: ReactNode
}

/**
 * The indicator reads the selected tab's box from ui-sdk's `--active-tab-*` variables, so it glides on
 * the swift curve instead of jumping.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TabsList({ className, variant = "underline", children, ...props }: TabsListProps) {
  return (
    <VariantContext value={variant}>
      <TabsListPrimitive
        {...props}
        className={cn(
          "relative isolate flex w-fit max-w-full items-center overflow-x-auto [scrollbar-width:none]",
          variant === "underline" && "gap-1 shadow-[inset_0_-1px_0_var(--color-border)]",
          variant === "pill" && "gap-1.5 p-px",
          className
        )}
      >
        {children}
        <TabsIndicator
          className={cn(
            "pointer-events-none absolute top-0 left-0 -z-10 opacity-0 data-visible:opacity-100",
            "translate-x-(--active-tab-left) translate-y-(--active-tab-top) w-(--active-tab-width) h-(--active-tab-height)",
            variant === "underline" &&
              "after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-ink",
            variant === "pill" && "rounded-full bg-control-active"
          )}
        />
      </TabsListPrimitive>
    </VariantContext>
  )
}

/**
 * One tab in a `TabsList`. It takes its look from the list's `variant`. Give each a unique `value` that matches
 * its `TabsPanel`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TabsTab({ className, ...props }: ClassNameProp<ComponentProps<typeof TabsTabPrimitive>>) {
  const variant = use(VariantContext)

  return (
    <TabsTabPrimitive
      {...props}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-2 font-medium whitespace-nowrap text-fg-muted outline-none select-none",
        "hover:text-fg focus-visible:outline-1 focus-visible:outline-focus focus-visible:-outline-offset-1 data-selected:text-ink data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
        // The list scrolls sideways when it runs out of room, which would clip an outer ring.
        variant === "underline" &&
          "h-9 rounded-md px-2.5 text-[13px]",
        variant === "pill" &&
          "h-7 rounded-full px-2.5 text-xs bg-action shadow-control dark:shadow-none data-selected:bg-transparent data-selected:shadow-none hover:not-data-selected:bg-control-hover",
        className
      )}
    />
  )
}

/**
 * A wrapper that stacks every panel in one grid cell, so the container keeps the size of the tallest panel when
 * you switch tabs. Panels inside stay mounted, and the ones not shown keep their box but stay out of sight, focus
 * and the accessibility tree.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TabsPanels({
  className,
  children
}: {
  readonly className?: string
  readonly children: ReactNode
}) {
  return (
    <StackedContext value={true}>
      <div className={cn("grid *:col-start-1 *:row-start-1", className)}>{children}</div>
    </StackedContext>
  )
}

const StackedContext = createContext(false)

// Preflight hides `[hidden]` with an `!important` rule in the base layer, which no utility can override. A
// stacked panel that is not shown trades `hidden` for `inert` and `invisible`, so it still sizes the cell.
// `until-found` stays, because find in page needs it and preflight leaves it alone.
function renderStacked(props: Record<string, unknown>) {
  const { hidden, ...rest } = props
  if (hidden === "until-found") return <div {...props} />

  const kept = hidden !== undefined

  return <div {...rest} inert={kept || undefined} data-kept={kept || undefined} />
}

const STACKED = { keepMounted: true, render: renderStacked }

/**
 * The content for one tab. Its `value` matches a `TabsTab`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TabsPanel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof TabsPanelPrimitive>>) {
  const stacked = use(StackedContext)

  return (
    <TabsPanelPrimitive
      {...(stacked ? STACKED : undefined)}
      {...props}
      className={cn(
        "outline-none focus-ring data-kept:invisible",
        className
      )}
    />
  )
}
