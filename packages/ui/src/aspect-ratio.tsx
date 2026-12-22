/**
 * A box that keeps a fixed width-to-height ratio.
 * @stability unstable
 * @since 0.0.1
 */
import { type ComponentProps, useMemo } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Props for `AspectRatio`. Every `div` prop passes through.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type AspectRatioProps = ComponentProps<"div"> & {
  /** Width over height, like `16 / 9`. */
  readonly ratio?: number
}

/**
 * A full-width box that holds `ratio` (1 by default) and clips its content. Direct children are stretched to fill it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AspectRatio({ ratio = 1, className, style, ...props }: AspectRatioProps) {
  const sized = useMemo(() => ({ ...style, aspectRatio: String(ratio) }), [ratio, style])

  return (
    <div
      {...props}
      style={sized}
      className={cn("relative w-full overflow-hidden *:size-full", className)}
    />
  )
}
