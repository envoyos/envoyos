/**
 * A scroll container with thin overlay scrollbars and optional edge fades.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import {
  ScrollArea as ScrollAreaRoot,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  ScrollAreaViewport
} from "@ui-sdk/react/scroll-area"

import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * Props for `ScrollArea`. `children` is required. `orientation` is `vertical`, `horizontal` or `both` and defaults
 * to `vertical`. `fade` defaults to `true`. `viewportClassName` styles the scrolling viewport. `type` defaults to
 * `hover`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ScrollAreaProps = ClassNameProp<Omit<ComponentProps<typeof ScrollAreaRoot>, "children">> & {
  readonly children: ReactNode
  readonly orientation?: "vertical" | "horizontal" | "both"
  /** Fades the edge content is hidden past, sized by how far it overflows. */
  readonly fade?: boolean
  readonly viewportClassName?: string
}

const SCROLLBAR =
  "flex touch-none p-[3px] opacity-0 transition-opacity duration-300 select-none data-visible:opacity-100 data-visible:duration-100 data-[orientation=horizontal]:h-2.5 data-[orientation=horizontal]:flex-col data-[orientation=vertical]:w-2.5"

const THUMB = "relative flex-1 rounded-full bg-ink/22 transition-colors hover:bg-ink/36 data-dragging:bg-ink/45"

/**
 * Thin overlay scrollbars that appear while you scroll or hover, then fade.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ScrollArea({
  children,
  orientation = "vertical",
  fade = true,
  type = "hover",
  className,
  viewportClassName,
  ...props
}: ScrollAreaProps) {
  return (
    <ScrollAreaRoot
      {...props}
      type={type}
      className={cn(
        // The root clips its content, so the focused viewport's ring is drawn on the root instead.
        "relative overflow-hidden [&:has(>:focus-visible)]:shadow-focus",
        className
      )}
    >
      <ScrollAreaViewport
        className={cn(
          "size-full overscroll-contain rounded-[inherit] outline-none",
          fade && orientation === "horizontal" &&
            "[--scroll-area-overflow-x-start:inherit] [--scroll-area-overflow-x-end:inherit] [--fade-r:min(var(--scroll-area-overflow-x-end,0px),24px)] [--fade-l:min(var(--scroll-area-overflow-x-start,0px),24px)] [mask-image:linear-gradient(to_right,transparent,#000_var(--fade-l),#000_calc(100%-var(--fade-r)),transparent)]",
          fade && orientation !== "horizontal" &&
            "[--scroll-area-overflow-y-start:inherit] [--scroll-area-overflow-y-end:inherit] [--fade-b:min(var(--scroll-area-overflow-y-end,0px),24px)] [--fade-t:min(var(--scroll-area-overflow-y-start,0px),24px)] [mask-image:linear-gradient(to_bottom,transparent,#000_var(--fade-t),#000_calc(100%-var(--fade-b)),transparent)]",
          viewportClassName
        )}
      >
        <ScrollAreaContent>{children}</ScrollAreaContent>
      </ScrollAreaViewport>
      {orientation === "horizontal" ? null : (
        <ScrollAreaScrollbar orientation="vertical" className={SCROLLBAR}>
          <ScrollAreaThumb className={THUMB} />
        </ScrollAreaScrollbar>
      )}
      {orientation === "vertical" ? null : (
        <ScrollAreaScrollbar orientation="horizontal" className={SCROLLBAR}>
          <ScrollAreaThumb className={THUMB} />
        </ScrollAreaScrollbar>
      )}
    </ScrollAreaRoot>
  )
}
