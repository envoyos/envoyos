import type { ComponentProps } from "react"

import { Toggle } from "@ui-sdk/react/toggle"
import {
  Toolbar as ToolbarRoot,
  ToolbarButton as ToolbarButtonPrimitive,
  ToolbarGroup as ToolbarGroupPrimitive,
  ToolbarInput as ToolbarInputPrimitive,
  ToolbarLink as ToolbarLinkPrimitive,
  ToolbarSeparator as ToolbarSeparatorPrimitive
} from "@ui-sdk/react/toolbar"

import { cn } from "./lib/cn.ts"

type Classed<T> = Omit<T, "className"> & { readonly className?: string }

export function Toolbar({ className, ...props }: Classed<ComponentProps<typeof ToolbarRoot>>) {
  return (
    <ToolbarRoot
      {...props}
      className={cn(
        "popup-surface inline-flex max-w-full items-center gap-0.5 rounded-xl bg-popover p-1 text-fg shadow-popover [scrollbar-width:none] data-[orientation=horizontal]:overflow-x-auto data-[orientation=vertical]:flex-col",
        className
      )}
    />
  )
}

const item =
  "inline-flex h-7 min-w-7 pointer-coarse:min-h-9 pointer-coarse:min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-[13px] font-medium whitespace-nowrap text-fg-muted no-underline outline-none transition-[background-color,color] duration-150 hover:duration-0 hover:bg-hover hover:text-fg active:bg-pressed focus-ring data-disabled:pointer-events-none data-disabled:opacity-35 [&_svg]:size-4 [&_svg]:shrink-0"

export function ToolbarButton({
  className,
  ...props
}: Classed<ComponentProps<typeof ToolbarButtonPrimitive>>) {
  return <ToolbarButtonPrimitive {...props} className={cn(item, className)} />
}

export function ToolbarLink({
  className,
  ...props
}: Classed<ComponentProps<typeof ToolbarLinkPrimitive>>) {
  return <ToolbarLinkPrimitive {...props} className={cn(item, className)} />
}

/** A toggle that joins the toolbar's arrow-key navigation; pressed, it holds the selected layer. */
export function ToolbarToggle({ className, ...props }: Classed<ComponentProps<typeof Toggle>>) {
  return (
    <Toggle
      {...props}
      className={cn(
        item,
        "data-pressed:bg-pressed data-pressed:text-ink data-pressed:hover:bg-pressed",
        className
      )}
    />
  )
}

export function ToolbarGroup({
  className,
  ...props
}: Classed<ComponentProps<typeof ToolbarGroupPrimitive>>) {
  return (
    <ToolbarGroupPrimitive
      {...props}
      className={cn("flex items-center gap-0.5 data-[orientation=vertical]:flex-col", className)}
    />
  )
}

export function ToolbarSeparator({
  className,
  ...props
}: Classed<ComponentProps<typeof ToolbarSeparatorPrimitive>>) {
  return (
    <ToolbarSeparatorPrimitive
      {...props}
      className={cn(
        "mx-1 h-5 w-px shrink-0 bg-border data-[orientation=horizontal]:mx-0 data-[orientation=horizontal]:my-1 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-5",
        className
      )}
    />
  )
}

export function ToolbarInput({
  className,
  ...props
}: Classed<ComponentProps<typeof ToolbarInputPrimitive>>) {
  return (
    <ToolbarInputPrimitive
      {...props}
      className={cn(
        "h-7 pointer-coarse:h-9 w-40 min-w-24 rounded-sm bg-field px-3 text-[13px] text-fg outline-none transition-shadow placeholder:text-fg-subtle focus-visible:shadow-focus data-disabled:opacity-45",
        className
      )}
    />
  )
}
