/**
 * Motion tokens shared by the kit: easing curves, durations, springs and transitions.
 * @stability unstable
 * @since 0.0.1
 */
import type { Transition } from "motion/react"

type Bezier = readonly [number, number, number, number]

/**
 * The `--ease-*` token curves for motion and torph, plus `sheet`, which only scripted drawers use.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const ease = {
  swift: [0.2, 0, 0, 1],
  snappy: [0.19, 1, 0.22, 1],
  inOut: [0.42, 0, 0.58, 1],
  sheet: [0.32, 0.72, 0, 1],
  quickOut: [0, 0, 0.2, 1]
} as const satisfies Record<string, Bezier>

/**
 * Durations in seconds, from `instant` to `slow`.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const duration = {
  instant: 0.1,
  fast: 0.12,
  base: 0.15,
  slow: 0.25,
  reveal: 0.2
} as const

/**
 * Spring transitions for `motion`. `snappy` and `layout` are stiff and settle fast, `smooth` is softer, and
 * `bouncy` overshoots.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const spring = {
  snappy: { type: "spring", stiffness: 520, damping: 42, mass: 1 },
  smooth: { type: "spring", stiffness: 300, damping: 34, mass: 1 },
  bouncy: { type: "spring", stiffness: 420, damping: 22, mass: 0.9 },
  layout: { type: "spring", stiffness: 480, damping: 44, mass: 1 }
} as const satisfies Record<string, Transition>

/**
 * Ready-made tween transitions: `morph` for size changes, `swift` for small moves, and `fade` for opacity.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const transition = {
  morph: { duration: duration.reveal, ease: ease.snappy },
  swift: { duration: duration.base, ease: ease.swift },
  fade: { duration: duration.fast, ease: "easeOut" }
} as const satisfies Record<string, Transition>

/**
 * A transition that jumps straight to its end, for reduced motion.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const INSTANT = { duration: 0 } as const satisfies Transition

/**
 * The horizontal offsets in pixels a field shakes through when it rejects input, and how long that takes.
 * @category theme
 * @stability unstable
 * @since 0.0.1
 */
export const SHAKE = {
  x: [0, -4, 4, -3, 3, -1, 0],
  transition: { duration: 0.32, ease: ease.inOut }
} as const

/**
 * Formats an easing curve as a CSS `cubic-bezier()` string, for the Web Animations API and CSS values.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export function cssBezier(curve: Bezier): string {
  return `cubic-bezier(${curve.join(", ")})`
}
