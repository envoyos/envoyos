/**
 * Skeleton loading placeholders, themed for the kit. Built on Skullet.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

import { type SkulletConfig, SkulletProvider } from "skullet/react"

export { Skeleton, SkeletonBox, SkeletonSuspense } from "skullet/react"
export type { SkeletonBoxProps, SkeletonProps } from "skullet/react"

/**
 * Bars are `ink` at low alpha, so one set of values follows the `.dark` class: black on light
 * surfaces, white on dark ones. Aave's pulse (full to half opacity, about 1.2s) instead of a sweep,
 * because a light highlight band reads as a flash on dark surfaces.
 */
const THEME = {
  light: {
    base: "color-mix(in srgb, var(--color-ink) 11%, transparent)",
    highlight: "transparent"
  },
  radius: "6px",
  animation: "pulse",
  speed: "fast"
} as const satisfies NonNullable<SkulletConfig["theme"]>

/** Swap in place as soon as the content is ready. */
const REVEAL = {
  order: "together",
  duration: 0,
  hold: 0
} as const satisfies SkulletConfig["reveal"]

/**
 * Skullet measures the real component rendered with sample data and draws bars in its shape.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SkeletonProvider({
  children,
  reveal = REVEAL
}: {
  readonly children: ReactNode
  readonly reveal?: SkulletConfig["reveal"]
}) {
  return (
    <SkulletProvider theme={THEME} mode="light" reveal={reveal}>
      {children}
    </SkulletProvider>
  )
}
