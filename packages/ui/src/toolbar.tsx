/**
 * Toolbar whose controls share arrow-key navigation. Wraps the UI SDK toolbar.
 * @stability unstable
 * @since 0.0.1
 */
import { Toggle } from "@ui-sdk/react/toggle"
import {
  Toolbar as ToolbarRoot,
  ToolbarButton as ToolbarButtonPrimitive,
  ToolbarGroup as ToolbarGroupPrimitive,
  ToolbarInput as ToolbarInputPrimitive,
  ToolbarLink as ToolbarLinkPrimitive,
  ToolbarSeparator as ToolbarSeparatorPrimitive
} from "@ui-sdk/react/toolbar"
import type { ComponentProps } from "react"

import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * A row of controls that share arrow-key navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Toolbar({ className, ...props }: ClassNameProp<ComponentProps<typeof ToolbarRoot>>) {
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

/**
 * A button that joins the toolbar's arrow-key navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolbarButton({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ToolbarButtonPrimitive>>) {
  return <ToolbarButtonPrimitive {...props} className={cn(item, className)} />
}

/**
 * A link that joins the toolbar's arrow-key navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolbarLink({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ToolbarLinkPrimitive>>) {
  return <ToolbarLinkPrimitive {...props} className={cn(item, className)} />
}

/**
 * A toggle that joins the toolbar's arrow-key navigation; pressed, it holds the selected layer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolbarToggle({ className, ...props }: ClassNameProp<ComponentProps<typeof Toggle>>) {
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

/**
 * Groups related toolbar controls. Lays them out in a row, or a column when vertical.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolbarGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ToolbarGroupPrimitive>>) {
  return (
    <ToolbarGroupPrimitive
      {...props}
      className={cn("flex items-center gap-0.5 data-[orientation=vertical]:flex-col", className)}
    />
  )
}

/**
 * A divider between toolbar controls.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolbarSeparator({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ToolbarSeparatorPrimitive>>) {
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

/**
 * A text input that joins the toolbar's arrow-key navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolbarInput({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ToolbarInputPrimitive>>) {
  return (
    <ToolbarInputPrimitive
      {...props}
      className={cn(
        "h-7 pointer-coarse:h-9 w-40 min-w-24 rounded-sm bg-field px-3 text-[13px] text-fg outline-none transition-shadow placeholder:text-fg-subtle focus-visible:shadow-focus focus-visible:outline-hidden data-disabled:opacity-45",
        className
      )}
    />
  )
}
