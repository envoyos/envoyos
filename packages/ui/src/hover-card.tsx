/**
 * A card that opens when the pointer rests on a link.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import {
  HoverCard as HoverCardRoot,
  HoverCardArrow,
  HoverCardContent as HoverCardContentPrimitive,
  HoverCardTrigger as HoverCardTriggerPrimitive
} from "@ui-sdk/react/hover-card"

import { cn } from "./lib/cn.ts"
import { FloatingArrow } from "./lib/floating-arrow.tsx"
import { floatingSurface, HOVER_OFFSET } from "./lib/overlays-styles.ts"

/**
 * Props for `HoverCard`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type HoverCardProps = ComponentProps<typeof HoverCardRoot>

/**
 * Root that holds the open state. It opens after 500ms of hover and closes 150ms after the pointer leaves, unless `delay` or `closeDelay` say otherwise.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HoverCard({ delay = 500, closeDelay = 150, ...props }: HoverCardProps) {
  return <HoverCardRoot delay={delay} closeDelay={closeDelay} {...props} />
}

/**
 * Props for `HoverCardTrigger`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type HoverCardTriggerProps =
  & Omit<
    ComponentProps<typeof HoverCardTriggerPrimitive>,
    "className"
  >
  & {
    readonly className?: string
  }

/**
 * The element that opens the card, styled as an underlined link.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * Props for `HoverCardContent`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * The card, 300px wide at most and kept inside the viewport with 12px of padding. `arrow` adds a pointer to the trigger.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
            <FloatingArrow />
          </HoverCardArrow>
        ) :
        null}
      {children}
    </HoverCardContentPrimitive>
  )
}
