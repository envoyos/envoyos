import { type ComponentProps, useMemo } from "react"

import { cn } from "./lib/cn.ts"

export type AspectRatioProps = ComponentProps<"div"> & {
  /** Width over height, like `16 / 9`. */
  readonly ratio?: number
}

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
