/**
 * Site navigation parts: top-level triggers and links, with panels that share one morphing viewport.
 * @stability unstable
 * @since 0.0.1
 */
import {
  NavigationMenu as NavigationMenuRoot,
  NavigationMenuContent as NavigationMenuContentPrimitive,
  NavigationMenuIndicator,
  NavigationMenuItem as NavigationMenuItemPrimitive,
  NavigationMenuLink as NavigationMenuLinkPrimitive,
  NavigationMenuList as NavigationMenuListPrimitive,
  NavigationMenuTrigger as NavigationMenuTriggerPrimitive,
  NavigationMenuViewport as NavigationMenuViewportPrimitive
} from "@ui-sdk/react/navigation-menu"
import type { ComponentProps, ReactNode } from "react"

import { ChevronDownIcon } from "./icons.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { POPUP_OFFSET } from "./lib/overlays-styles.ts"

/**
 * One viewport holds every panel and morphs its size between them, like ConnectKit's modal.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NavigationMenu({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof NavigationMenuRoot>, "children">> & {
  readonly children?: ReactNode
  readonly sideOffset?: number
}) {
  return (
    <NavigationMenuRoot {...props} className={cn("relative min-w-0 max-w-full", className)}>
      {children}
      <NavigationMenuViewportPrimitive
        sideOffset={sideOffset}
        collisionPadding={16}
        className={cn(
          "popup-surface relative z-50 h-(--viewport-height) w-(--viewport-width) max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg bg-popover text-fg shadow-popover outline-none [--panel-height:var(--available-height)]",
          // Opening and closing is the menus' 100ms pop from 96%; only the size morph between panels takes its time.
          "origin-(--transform-origin) transition-[width,height,left,top,opacity,scale] duration-[350ms,350ms,350ms,350ms,100ms,100ms] ease-[var(--ease-snappy),var(--ease-snappy),var(--ease-snappy),var(--ease-snappy),ease-out,ease-out]",
          "starting:scale-96 starting:opacity-0 ending:scale-96 ending:opacity-0 motion-reduce:transition-opacity"
        )}
      />
    </NavigationMenuRoot>
  )
}

/**
 * The row of top-level items. It wraps onto more lines when it runs out of width, and holds the indicator that
 * follows the active item.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NavigationMenuList({
  className,
  children,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof NavigationMenuListPrimitive>, "children">> & {
  readonly children?: ReactNode
}) {
  return (
    <NavigationMenuListPrimitive
      {...props}
      className={cn("relative isolate m-0 flex flex-wrap justify-center list-none items-center gap-0.5 p-0", className)}
    >
      {children}
      <NavigationMenuIndicator
        className={cn(
          "pointer-events-none absolute top-0 left-0 -z-10 h-(--active-item-height) w-(--active-item-width) translate-x-(--active-item-left) translate-y-(--active-item-top) rounded-md bg-hover opacity-0",
          "transition-[translate,width,opacity] duration-150 ease-swift data-open:opacity-100 motion-reduce:transition-none"
        )}
      />
    </NavigationMenuListPrimitive>
  )
}

/**
 * One top-level entry, holding a trigger with its panel or a plain link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const NavigationMenuItem = NavigationMenuItemPrimitive

const topLevel =
  "group/nav inline-flex h-8 pointer-coarse:h-10 items-center gap-1.5 rounded-md px-2.5 max-sm:px-2 text-[13px] font-medium whitespace-nowrap text-fg-muted no-underline outline-none transition-colors duration-150 hover:text-fg focus-ring data-open:text-ink data-current:text-ink data-disabled:pointer-events-none data-disabled:opacity-40"

/**
 * A top-level button that opens a panel. Its chevron flips while the panel is open.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NavigationMenuTrigger({
  className,
  children,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof NavigationMenuTriggerPrimitive>, "children">> & {
  readonly children?: ReactNode
}) {
  return (
    <NavigationMenuTriggerPrimitive {...props} className={cn(topLevel, className)}>
      {children}
      <ChevronDownIcon
        aria-hidden="true"
        className="size-3.5 text-icon transition-transform duration-150 ease-snappy group-data-open/nav:rotate-180"
      />
    </NavigationMenuTriggerPrimitive>
  )
}

/**
 * A plain link at the top level, beside the triggers.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NavigationMenuTopLink({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof NavigationMenuLinkPrimitive>>) {
  return <NavigationMenuLinkPrimitive {...props} className={cn(topLevel, className)} />
}

/**
 * The panel that opens under a trigger. It renders inside the shared viewport.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NavigationMenuContent({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof NavigationMenuContentPrimitive>>) {
  return (
    <NavigationMenuContentPrimitive
      {...props}
      className={cn(
        "absolute start-0 top-0 max-h-(--panel-height) w-max max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain p-2 outline-none",
        "transition-[opacity,translate] duration-150 ease-snappy starting:opacity-0 ending:opacity-0",
        "data-[motion=from-end]:starting:translate-x-12 data-[motion=to-end]:ending:translate-x-12",
        "data-[motion=from-start]:starting:-translate-x-12 data-[motion=to-start]:ending:-translate-x-12",
        "motion-reduce:transition-none",
        className
      )}
    />
  )
}

/**
 * Props for `NavigationMenuLink`. `title` is required. `description` and `icon` are optional.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type NavigationMenuLinkProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof NavigationMenuLinkPrimitive>, "children" | "title">
  >
  & {
    readonly title: ReactNode
    readonly description?: ReactNode
    readonly icon?: ReactNode
  }

/**
 * A rich link inside a panel: icon tile, title and one line under it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NavigationMenuLink({
  className,
  title,
  description,
  icon,
  ...props
}: NavigationMenuLinkProps) {
  return (
    <NavigationMenuLinkPrimitive
      {...props}
      className={cn(
        "group/link flex items-start gap-3 rounded-md p-2.5 text-fg no-underline outline-none transition-colors duration-100 hover:bg-hover focus-ring active:bg-pressed data-current:bg-pressed",
        className
      )}
    >
      {icon ?
        (
          <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-popover text-icon-strong shadow-hairline transition-colors duration-100 group-hover/link:text-fg [&_svg]:size-[18px]">
            {icon}
          </span>
        ) :
        null}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[13px] leading-5 font-medium">{title}</span>
        {description ? <span className="text-[13px] leading-[18px] text-fg-muted">{description}</span> : null}
      </span>
    </NavigationMenuLinkPrimitive>
  )
}
