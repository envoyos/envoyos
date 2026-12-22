import type { ComponentProps, ReactNode } from "react"

import {
  HoverCard as HoverCardRoot,
  HoverCardArrow,
  HoverCardContent as HoverCardContentPrimitive,
  HoverCardTrigger as HoverCardTriggerPrimitive
} from "@ui-sdk/react/hover-card"

import { cn } from "./lib/cn.ts"
import { floatingSurface, HOVER_OFFSET } from "./lib/overlays-styles.ts"

export type HoverCardProps = ComponentProps<typeof HoverCardRoot>

export function HoverCard({ delay = 500, closeDelay = 150, ...props }: HoverCardProps) {
  return <HoverCardRoot delay={delay} closeDelay={closeDelay} {...props} />
}

export type HoverCardTriggerProps =
  & Omit<
    ComponentProps<typeof HoverCardTriggerPrimitive>,
    "className"
  >
  & {
    readonly className?: string
  }

export function HoverCardTrigger({ className, ...props }: HoverCardTriggerProps) {
  return (
    <HoverCardTriggerPrimitive
      {...props}
      className={cn(
        "rounded-[4px] font-medium text-fg underline decoration-border-strong decoration-[1.5px] underline-offset-4 transition-colors hover:decoration-fg-subtle focus-ring",
        className
      )}
    />
  )
}

export type HoverCardContentProps =
  & Omit<
    ComponentProps<typeof HoverCardContentPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly children?: ReactNode
    readonly arrow?: boolean
  }

export function HoverCardContent({
  className,
  children,
  sideOffset = HOVER_OFFSET,
  collisionPadding = 12,
  arrow = false,
  ...props
}: HoverCardContentProps) {
  return (
    <HoverCardContentPrimitive
      {...props}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        floatingSurface,
        "w-[300px] max-w-[calc(100vw-24px)] rounded-lg p-4 transition-[opacity,scale,translate] duration-200 ease-swift data-[side=bottom]:starting:-translate-y-1 data-[side=top]:starting:translate-y-1",
        className
      )}
    >
      {arrow ?
        (
          <HoverCardArrow className="text-popover data-[side=bottom]:-top-[7px] data-[side=left]:-right-[10px] data-[side=left]:rotate-90 data-[side=right]:-left-[10px] data-[side=right]:-rotate-90 data-[side=top]:-bottom-[7px] data-[side=top]:rotate-180">
            {/* The stroke continues the surface's ring around the arrow; the fill hides the ring at its base. */}
            <svg width="16" height="8" viewBox="0 0 16 8" aria-hidden="true" className="block overflow-visible">
              <path
                d="M0 8c3 0 5-2 6.6-4.2a1.7 1.7 0 0 1 2.8 0C11 6 13 8 16 8"
                fill="currentColor"
                stroke="var(--color-border)"
              />
            </svg>
          </HoverCardArrow>
        ) :
        null}
      {children}
    </HoverCardContentPrimitive>
  )
}
