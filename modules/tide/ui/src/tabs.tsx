import { type ComponentProps, createContext, type ReactNode, use } from "react"

import {
  Tabs as TabsRoot,
  TabsIndicator,
  TabsList as TabsListPrimitive,
  TabsPanel as TabsPanelPrimitive,
  TabsTab as TabsTabPrimitive
} from "@ui-sdk/react/tabs"

import { cn } from "./lib/cn.ts"

type Classed<T> = Omit<T, "className"> & { readonly className?: string }

export type TabsVariant = "underline" | "pill"

const VariantContext = createContext<TabsVariant>("underline")

export function Tabs({ className, ...props }: Classed<ComponentProps<typeof TabsRoot>>) {
  return <TabsRoot {...props} className={cn("flex flex-col gap-5", className)} />
}

export type TabsListProps = Classed<Omit<ComponentProps<typeof TabsListPrimitive>, "children">> & {
  readonly variant?: TabsVariant
  readonly children?: ReactNode
}

/**
 * The indicator reads the selected tab's box from ui-sdk's `--active-tab-*` variables, so it glides on
 * the swift curve instead of jumping.
 */
export function TabsList({ className, variant = "underline", children, ...props }: TabsListProps) {
  return (
    <VariantContext value={variant}>
      <TabsListPrimitive
        {...props}
        className={cn(
          "relative isolate flex w-fit max-w-full items-center overflow-x-auto [scrollbar-width:none]",
          variant === "underline" && "gap-1 shadow-[inset_0_-1px_0_var(--color-border)]",
          variant === "pill" && "gap-0.5 rounded-md bg-field p-1",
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
            // In dark the thumb steps up from the track instead of casting a shadow (Aave's segmented control).
            variant === "pill" && "rounded-sm bg-bg shadow-knob dark:bg-field-2 dark:shadow-none"
          )}
        />
      </TabsListPrimitive>
    </VariantContext>
  )
}

export function TabsTab({ className, ...props }: Classed<ComponentProps<typeof TabsTabPrimitive>>) {
  const variant = use(VariantContext)
  return (
    <TabsTabPrimitive
      {...props}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-2 font-medium whitespace-nowrap text-fg-muted outline-none select-none",
        "hover:text-fg focus-ring data-selected:text-ink data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
        // The list scrolls sideways when it runs out of room, which would clip an outer ring.
        variant === "underline" &&
          "h-11 rounded-sm px-2.5 text-[15px] focus-visible:shadow-[inset_0_0_0_2px_var(--color-accent)]",
        variant === "pill" && "h-9 rounded-sm px-3.5 text-sm",
        className
      )}
    />
  )
}

export function TabsPanels({
  className,
  children
}: {
  readonly className?: string
  readonly children: ReactNode
}) {
  return <div className={cn("grid *:col-start-1 *:row-start-1", className)}>{children}</div>
}

export function TabsPanel({
  className,
  ...props
}: Classed<ComponentProps<typeof TabsPanelPrimitive>>) {
  return (
    <TabsPanelPrimitive
      {...props}
      className={cn(
        "outline-none focus-ring",
        className
      )}
    />
  )
}
