import { useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"

export interface DropMarkProps {
  readonly size?: number
  /** Set when the mark stands alone; without it the mark is decorative. */
  readonly label?: string
  readonly className?: string
}

/**
 * tide's mark: a drop with a wave of water inside. One ink, `currentColor`, so it follows the text
 * colour on paper and on ink; the water is the same ink at lower opacity.
 */
export function DropMark({ size = 24, label, className }: DropMarkProps) {
  const a11y = label === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": label }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...a11y}>
      <path
        d="M12 3.25S5.5 9.6 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 9.6 12 3.25 12 3.25Z"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.75 14.75c1.42-1.4 2.83-1.4 4.25 0s2.83 1.4 4.25 0a4.25 4.25 0 0 1-8.5 0Z"
        fill="currentColor"
        fillOpacity={0.55}
      />
    </svg>
  )
}

const LOCKUP_SIZES = {
  sm: { mark: 20, text: "text-[17px]", gap: "gap-1.5" },
  md: { mark: 28, text: "text-[24px]", gap: "gap-2" },
  lg: { mark: 44, text: "text-[38px]", gap: "gap-3" }
} as const

/**
 * Mark and the lowercase "tide" wordmark, both in the current text colour. `wordmarkClassName` lets a sidebar fade the
 * word in its icon rail.
 */
export function Lockup({
  size = "md",
  className,
  wordmarkClassName
}: {
  readonly size?: keyof typeof LOCKUP_SIZES
  readonly className?: string
  readonly wordmarkClassName?: string
}) {
  const dimensions = LOCKUP_SIZES[size]
  return (
    <span className={cn("inline-flex items-center", dimensions.gap, className)}>
      <DropMark size={dimensions.mark} className="shrink-0" />
      <span
        className={cn(
          "font-display leading-none font-semibold tracking-[-0.045em] whitespace-nowrap",
          dimensions.text,
          wordmarkClassName
        )}
      >
        tide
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
      <DropMark size={Math.round(size * 0.62)} />
    </span>
  )
}
