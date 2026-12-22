/**
 * A short hint that opens on hover or focus.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import {
  Tooltip as TooltipRoot,
  TooltipArrow,
  TooltipContent as TooltipContentPrimitive,
  TooltipShortcut,
  TooltipTrigger as TooltipTriggerPrimitive
} from "@ui-sdk/react/tooltip"

import { cn } from "./lib/cn.ts"
import { FloatingArrow } from "./lib/floating-arrow.tsx"
import { POPUP_OFFSET, tooltipSurface } from "./lib/overlays-styles.ts"

/**
 * Props for `Tooltip`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type TooltipProps = ComponentProps<typeof TooltipRoot>

/**
 * Root that holds the open state. It opens after 450ms and closes after 80ms, unless `delay` or `closeDelay` say otherwise.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Tooltip({ delay = 450, closeDelay = 80, ...props }: TooltipProps) {
  return <TooltipRoot delay={delay} closeDelay={closeDelay} {...props} />
}

/**
 * Props for `TooltipTrigger`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type TooltipTriggerProps =
  & Omit<
    ComponentProps<typeof TooltipTriggerPrimitive>,
    "className"
  >
  & {
    readonly className?: string
  }

/**
 * The element the tooltip describes. It gets the kit focus ring.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TooltipTrigger({ className, ...props }: TooltipTriggerProps) {
  return <TooltipTriggerPrimitive {...props} className={cn("outline-none focus-ring", className)} />
}

/**
 * Props for `TooltipContent`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type TooltipContentProps =
  & Omit<
    ComponentProps<typeof TooltipContentPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly children?: ReactNode
    readonly arrow?: boolean
    /** Shows the tooltip's `shortcut`, like ⌘K, after the text. */
    readonly showShortcut?: boolean
  }

/**
 * The tooltip bubble, 260px wide at most. `arrow` adds a pointer to the trigger, and `showShortcut` adds the shortcut set on `Tooltip`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function TooltipContent({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  collisionPadding = 8,
  arrow = false,
  showShortcut = false,
  ...props
}: TooltipContentProps) {
  return (
    <TooltipContentPrimitive
      {...props}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        tooltipSurface,
        "flex max-w-[min(260px,calc(100vw-16px))] items-center gap-2 rounded-sm px-2.5 py-1.5 text-[13px] leading-[18px] font-medium text-balance wrap-break-word",
        className
      )}
    >
      {arrow ?
        (
          <TooltipArrow className="text-tooltip data-[side=bottom]:-top-[5px] data-[side=left]:-right-[8px] data-[side=left]:rotate-90 data-[side=right]:-left-[8px] data-[side=right]:-rotate-90 data-[side=top]:-bottom-[5px] data-[side=top]:rotate-180">
            <FloatingArrow size="sm" />
          </TooltipArrow>
        ) :
        null}
      {children}
      {showShortcut ?
        <TooltipShortcut className="-me-1 rounded-[5px] bg-pressed px-1.5 py-px text-[12px] text-fg-muted tabular" /> :
        null}
    </TooltipContentPrimitive>
  )
}
