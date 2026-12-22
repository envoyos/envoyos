import type { ComponentProps, ReactNode } from "react"

import {
  Tooltip as TooltipRoot,
  TooltipArrow,
  TooltipContent as TooltipContentPrimitive,
  TooltipShortcut,
  TooltipTrigger as TooltipTriggerPrimitive
} from "@ui-sdk/react/tooltip"

import { cn } from "./lib/cn.ts"
import { POPUP_OFFSET, tooltipSurface } from "./lib/overlays-styles.ts"

export type TooltipProps = ComponentProps<typeof TooltipRoot>

export function Tooltip({ delay = 450, closeDelay = 80, ...props }: TooltipProps) {
  return <TooltipRoot delay={delay} closeDelay={closeDelay} {...props} />
}

export type TooltipTriggerProps =
  & Omit<
    ComponentProps<typeof TooltipTriggerPrimitive>,
    "className"
  >
  & {
    readonly className?: string
  }

export function TooltipTrigger({ className, ...props }: TooltipTriggerProps) {
  return <TooltipTriggerPrimitive {...props} className={cn("outline-none focus-ring", className)} />
}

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
            {/* The stroke continues the surface's ring around the arrow; the fill hides the ring at its base. */}
            <svg width="12" height="6" viewBox="0 0 12 6" aria-hidden="true" className="block overflow-visible">
              <path
                d="M0 6c2.3 0 3.6-1.6 4.8-3.2a1.5 1.5 0 0 1 2.4 0C8.4 4.4 9.7 6 12 6"
                fill="currentColor"
                stroke="var(--color-border)"
              />
            </svg>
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
