/**
 * The workspace mark and wordmark.
 * @stability unstable
 * @since 0.0.1
 */
import type { Ref } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Dimensions are CSS pixels. Supply a label when the mark stands alone.
 * @stability unstable
 * @category brand
 * @since 0.0.1
 */
export interface BrandMarkProps {
  readonly ref?: Ref<SVGSVGElement>
  readonly size?: number
  readonly label?: string
  readonly className?: string
}

/**
 * Default workspace mark for installations without a public image.
 * @stability unstable
 * @category brand
 * @since 0.0.1
 */
export function BrandMark({ size = 24, label, className, ref }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 512 512"
      className={cn("shrink-0 rounded-[22%]", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label}
    >
      <rect width="512" height="512" rx="112" fill="#202129" />
      <rect x="100" y="100" width="124" height="312" rx="28" fill="#F4F4F6" />
      <rect x="260" y="100" width="152" height="138" rx="28" fill="#A7B1FF" />
      <rect x="260" y="274" width="152" height="138" rx="28" fill="#F4F4F6" />
    </svg>
  )
}

const LOCKUP_SIZES = {
  sm: { mark: 20, text: "text-[17px]", gap: "gap-1.5" },
  md: { mark: 28, text: "text-[24px]", gap: "gap-2" },
  lg: { mark: 44, text: "text-[38px]", gap: "gap-3" }
} as const

/**
 * The mark paired with the lowercase wordmark.
 * @stability unstable
 * @category brand
 * @since 0.0.1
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
      <BrandMark size={dimensions.mark} />
      <span
        className={cn(
          "font-display leading-none font-semibold tracking-[-0.045em] whitespace-nowrap",
          dimensions.text,
          wordmarkClassName
        )}
      >
        workspace
      </span>
    </span>
  )
}
