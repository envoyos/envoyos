/**
 * A vertical timeline of events, each with a marker, a title, a time and a description.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Timeline as TimelineRoot,
  TimelineConnector as TimelineConnectorPrimitive,
  TimelineDescription as TimelineDescriptionPrimitive,
  TimelineItem as TimelineItemPrimitive,
  TimelineMarker as TimelineMarkerPrimitive,
  TimelineTime as TimelineTimePrimitive,
  TimelineTitle as TimelineTitlePrimitive
} from "@ui-sdk/react/timeline"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps, ReactNode } from "react"

import { type ClassNameProp, cn, type WithNode } from "./lib/cn.ts"

/**
 * The list of events. It stacks `TimelineItem`s in a column.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Timeline({
  className,
  children,
  ...props
}: WithNode<ComponentProps<typeof TimelineRoot>>) {
  return (
    <TimelineRoot {...props} className={cn("flex flex-col", className)}>
      {children}
    </TimelineRoot>
  )
}

/**
 * Each event rises in a beat after the one above it, using the item's own index.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimelineItem({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof TimelineItemPrimitive>>) {
  return (
    <TimelineItemPrimitive
      {...props}
      className={cn(
        "group/timeline relative grid grid-cols-[28px_1fr_auto] gap-x-3 pb-6 outline-none last:pb-0 focus-visible:rounded-md focus-visible:shadow-focus focus-visible:outline-hidden",
        "animate-[timeline-rise_0.5s_var(--ease-snappy)_both] [animation-delay:calc(min(var(--timeline-index,0),8)*60ms)] motion-reduce:animate-none",
        className
      )}
    />
  )
}

const markerVariants = cva(
  "relative z-10 col-start-1 row-span-3 row-start-1 grid size-7 place-items-center rounded-full [&_svg]:size-3.5",
  {
    variants: {
      tone: {
        neutral: "bg-bg-3 text-icon-strong",
        valid: "bg-valid-tint text-valid-fg",
        accent: "bg-accent-100 text-accent-700",
        warning: "bg-warning-tint text-warning-fg",
        danger: "bg-danger-tint text-danger-fg",
        dot:
          "after:size-2 after:rounded-full after:bg-icon after:content-[''] data-current:after:bg-accent data-current:after:shadow-[0_0_0_4px_var(--color-accent-100)]"
      }
    },
    defaultVariants: { tone: "neutral" }
  }
)

/**
 * Props for `TimelineMarker`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type TimelineMarkerProps =
  & ClassNameProp<ComponentProps<typeof TimelineMarkerPrimitive>>
  & VariantProps<typeof markerVariants>
  & { readonly children?: ReactNode }

/**
 * The round marker at the start of an event. `tone` colors it, and `dot` draws a small dot that highlights when the item is current.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimelineMarker({ className, tone, ...props }: TimelineMarkerProps) {
  return <TimelineMarkerPrimitive {...props} className={cn(markerVariants({ tone }), className)} />
}

/**
 * The line from one marker to the next. It is hidden on the last item and turns green when the step is complete.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimelineConnector({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof TimelineConnectorPrimitive>>) {
  return (
    <TimelineConnectorPrimitive
      {...props}
      className={cn(
        "absolute top-8 bottom-1 left-[13.5px] w-px bg-border data-complete:bg-valid/40 group-last/timeline:hidden group-data-last/timeline:hidden",
        className
      )}
    />
  )
}

/**
 * The event's title.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimelineTitle({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof TimelineTitlePrimitive>>) {
  return (
    <TimelineTitlePrimitive
      {...props}
      className={cn(
        "col-start-2 self-center pt-1 text-[15px] leading-5 font-medium text-fg",
        className
      )}
    />
  )
}

/**
 * The event's time, at the trailing edge of the first row.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimelineTime({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof TimelineTimePrimitive>>) {
  return (
    <TimelineTimePrimitive
      {...props}
      className={cn(
        "col-start-3 row-start-1 pt-1 text-[13px] leading-5 text-fg-subtle tabular",
        className
      )}
    />
  )
}

/**
 * Longer text under the title.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function TimelineDescription({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof TimelineDescriptionPrimitive>>) {
  return (
    <TimelineDescriptionPrimitive
      {...props}
      className={cn("col-span-2 col-start-2 mt-0.5 text-sm leading-5 text-fg-muted", className)}
    />
  )
}
