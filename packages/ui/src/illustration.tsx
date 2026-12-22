/**
 * The frame for the monochrome line illustrations used in onboarding, status and empty states. Each drawing is its own
 * component in `illustrations/*`, so a screen bundles only the drawings it renders.
 * @stability unstable
 * @since 0.0.1
 */
import { type ReactNode, useId } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Props every drawing accepts. Size and colour come from `className`; the stroke follows `currentColor`.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export interface IllustrationProps {
  readonly className?: string | undefined
}

/**
 * Decorative 96-unit artwork frame with the shared stroke gradient. Children are the drawing's shapes, and shapes that
 * cover others fill with `--surface` so they match the card or dialog behind them. The adjacent heading supplies the
 * accessible name.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function Illustration({ children, className }: IllustrationProps & { readonly children: ReactNode }) {
  const id = useId()

  return (
    <svg
      aria-hidden="true"
      className={cn("size-20 shrink-0 text-fg", className)}
      viewBox="0 0 96 96"
      fill="none"
      stroke={`url(#${id})`}
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="26" x2="54" y1="6" y2="94">
          <stop stopColor="currentColor" stopOpacity=".96" />
          <stop offset=".58" stopColor="currentColor" stopOpacity=".62" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".22" />
        </linearGradient>
      </defs>
      {children}
    </svg>
  )
}
