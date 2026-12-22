/**
 * Carousel parts: the root, viewport, slides, arrows, controls row and page dots.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import {
  Carousel as CarouselRoot,
  CarouselContent as CarouselContentPrimitive,
  CarouselIndicator,
  CarouselIndicatorGroup,
  CarouselItem as CarouselItemPrimitive,
  CarouselNext as CarouselNextPrimitive,
  CarouselPrevious as CarouselPreviousPrimitive,
  CarouselViewport as CarouselViewportPrimitive
} from "@ui-sdk/react/carousel"
import { ChevronLeftIcon, ChevronRightIcon } from "./icons.tsx"

import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn, type WithNode } from "./lib/cn.ts"

/**
 * The carousel root. It lays out the viewport and the controls row in a column.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Carousel({ className, ...props }: ClassNameProp<ComponentProps<typeof CarouselRoot>>) {
  return <CarouselRoot {...props} className={cn("group/carousel relative flex w-full flex-col gap-4", className)} />
}

/**
 * The scrolling window over the slides. It hides overflow and shows a grabbing cursor while dragging.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CarouselViewport({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CarouselViewportPrimitive>>) {
  return (
    <CarouselViewportPrimitive
      {...props}
      className={cn(
        "overflow-hidden rounded-[10px] [scrollbar-width:none] data-dragging:cursor-grabbing",
        className
      )}
    />
  )
}

/**
 * The track that holds the slides. It runs horizontally, or vertically when the carousel is vertical.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CarouselContent({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CarouselContentPrimitive>>) {
  return (
    <CarouselContentPrimitive
      {...props}
      className={cn("flex gap-4 data-[orientation=vertical]:flex-col", className)}
    />
  )
}

/**
 * Slides sit back to 96% and dim as they move off the current page. They follow
 * `--carousel-item-progress` on every frame of a drag, so the depth tracks the finger instead of
 * snapping when the page changes.
 *
 * The depth is drawn on an inner frame, never the slide: a scaled slide shrinks the viewport's
 * scroll width, so the last page could never be reached and the slides would jitter against the end.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CarouselItem({
  className,
  children,
  ...props
}: WithNode<ComponentProps<typeof CarouselItemPrimitive>>) {
  return (
    <CarouselItemPrimitive {...props} className={cn("min-w-0 shrink-0 grow-0 basis-full", className)}>
      <div className="h-full [--away:min(1,max(var(--carousel-item-progress,0),calc(var(--carousel-item-progress,0)*-1)))] scale-[calc(1-var(--away)*0.04)] opacity-[calc(1-var(--away)*0.4)] motion-reduce:scale-100">
        {children}
      </div>
    </CarouselItemPrimitive>
  )
}

/*
 * Arrows sit in the controls row under the slides (with the dots between them), never over the
 * slide, so they cover no content. At either end the arrow dims in place instead of disappearing,
 * so nothing in the row moves.
 */
const ARROW =
  "relative grid size-8 shrink-0 place-items-center surface-control rounded-md text-fg-muted outline-none transition-[opacity,background-color] duration-180 ease-snappy hover:duration-0 hover:bg-control-hover hover:text-fg active:bg-pressed focus-ring data-disabled:pointer-events-none data-disabled:opacity-35  pointer-coarse:before:absolute pointer-coarse:before:-inset-1.5"

/**
 * The arrow that goes to the previous page. It dims at the start instead of disappearing, and is named "Previous"
 * unless `labels.previous` is set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CarouselPrevious({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CarouselPreviousPrimitive>>) {
  const labels = useUiLabels()

  return (
    <CarouselPreviousPrimitive aria-label={labels.previous ?? "Previous"} {...props} className={cn(ARROW, className)}>
      <ChevronLeftIcon aria-hidden="true" className="size-4" strokeWidth={2.2} />
    </CarouselPreviousPrimitive>
  )
}

/**
 * The arrow that goes to the next page. It dims at the end instead of disappearing, and is named "Next" unless
 * `labels.next` is set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CarouselNext({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CarouselNextPrimitive>>) {
  const labels = useUiLabels()

  return (
    <CarouselNextPrimitive aria-label={labels.next ?? "Next"} {...props} className={cn(ARROW, className)}>
      <ChevronRightIcon aria-hidden="true" className="size-4" strokeWidth={2.2} />
    </CarouselNextPrimitive>
  )
}

/**
 * The row under the slides: Previous, the dots and Next, spread across the carousel's width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CarouselControls(
  { className, children }: { readonly className?: string; readonly children?: ReactNode }
) {
  return <div className={cn("flex items-center justify-between gap-3", className)}>{children}</div>
}

/**
 * Dots that stretch into a pill for the current page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CarouselDots({
  count,
  className
}: {
  readonly count: number
  readonly className?: string
}) {
  const labels = useUiLabels()

  return (
    <CarouselIndicatorGroup
      className={cn("flex h-6 items-center justify-center", className)}
    >
      {Array.from({ length: count }, (_, index) => (
        <CarouselIndicator
          key={index}
          page={index + 1}
          aria-label={labels.page?.(index + 1) ?? "Page " + (index + 1)}
          // The 6px dot keeps a 24px hit area.
          className="grid size-6 shrink-0 place-items-center rounded-full outline-none focus-ring after:h-1 after:w-1 after:rounded-full after:bg-field-2 after:transition-[width,background-color] after:duration-150 hover:after:bg-icon data-selected:after:w-3 data-selected:after:bg-ink"
        />
      ))}
    </CarouselIndicatorGroup>
  )
}
