/**
 * Original envoyos marks on a 24-unit grid.
 * @stability unstable
 * @since 0.0.1
 */
import { useMemo } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Paths use even-odd winding for the counters.
 * @stability unstable
 * @category brand
 * @since 0.0.1
 */
export const marks = {
  Relay: "M2 17 10 3h5L7 17zM8 21 18 3l3 5.2L14 21zM16.5 21l5-9 2 3.6-3 5.4z",
  Pulse:
    "M12 1C5.9 1 1 5.9 1 12s4.9 11 11 11c4.5 0 8.4-2.7 10.1-6.5h-5.6A6.5 6.5 0 0 1 5.8 14H23v-2C23 5.9 18.1 1 12 1Zm0 4.5c2.9 0 5.4 1.9 6.2 4.5H5.8A6.5 6.5 0 0 1 12 5.5Z",
  Fold: "M1 5l11-4 11 4-11 5zM1 8l9 4v11l-9-5zM14 12l9-4v5l-9 5zM14 20l9-5v3l-9 5z",
  Axis:
    "M10 1h4l.9 6.6L21 5l2 3.5-5.4 4L23 16l-2 3.5-6.1-2.8L14 23h-4l-.9-6.3L3 19.5 1 16l5.4-3.5L1 8.5 3 5l6.1 2.6ZM12 9l-3 3 3 3 3-3Z"
} as const

/**
 * Dimensions are CSS pixels. Supply a label when the mark stands alone.
 * @stability unstable
 * @category brand
 * @since 0.0.1
 */
export interface BrandMarkProps {
  readonly size?: number
  readonly label?: string
  readonly className?: string
  readonly variant?: keyof typeof marks | undefined
}

/**
 * Monochrome symbol that inherits the surrounding ink.
 * @stability unstable
 * @category brand
 * @since 0.0.1
 */
export function BrandMark({ size = 24, label, className, variant = "Pulse" }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label}
    >
      <path d={marks[variant]} fillRule="evenodd" fill="currentColor" />
    </svg>
  )
}

const LOCKUP_SIZES = {
  sm: { mark: 20, text: "text-[17px]", gap: "gap-1.5" },
  md: { mark: 28, text: "text-[24px]", gap: "gap-2" },
  lg: { mark: 44, text: "text-[38px]", gap: "gap-3" }
} as const

/**
 * Wordmark with the selected symbol at the same optical size.
 * @category brand
 * @stability unstable
 * @since 0.0.1
 */
export function Lockup({
  size = "md",
  className,
  variant,
  wordmarkClassName
}: {
  readonly variant?: keyof typeof marks | undefined
  readonly size?: keyof typeof LOCKUP_SIZES
  readonly className?: string
  readonly wordmarkClassName?: string
}) {
  const dimensions = LOCKUP_SIZES[size]
  return (
    <span className={cn("inline-flex items-center", dimensions.gap, className)}>
      <BrandMark variant={variant} size={dimensions.mark} className="shrink-0" />
      <span
        className={cn(
          "font-display leading-none font-semibold tracking-[-0.045em] whitespace-nowrap",
          dimensions.text,
          wordmarkClassName
        )}
      >
        envoyos
      </span>
    </span>
  )
}

/** The mark on a rounded-square tile: white on ink, or ink on paper. No brand hue. */
export function AppIcon({ size = 64, tone = "ink" }: { readonly size?: number; readonly tone?: "ink" | "paper" }) {
  const box = useMemo(() => ({ width: size, height: size, borderRadius: size * 0.235 }), [size])
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center",
        // The faint inner edge keeps the ink tile's silhouette on dark grounds, as iOS does.
        tone === "ink"
          ? "bg-[#171717] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.1)]"
          : "bg-white text-[#171717] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)]"
      )}
      style={box}
    >
      <BrandMark size={Math.round(size * 0.62)} />
    </span>
  )
}
