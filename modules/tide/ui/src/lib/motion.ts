import type { Transition } from "motion/react"

type Bezier = readonly [number, number, number, number]

/** Same curves as the `--ease-*` tokens, for motion and torph. */
export const ease = {
  swift: [0.175, 0.885, 0.32, 1.1],
  snappy: [0.19, 1, 0.22, 1],
  overshoot: [0.175, 0.885, 0.32, 1.275],
  anticipate: [1, -0.4, 0.35, 0.95],
  inOut: [0.42, 0, 0.58, 1],
  outQuint: [0.23, 1, 0.32, 1],
  sheet: [0.15, 1.15, 0.6, 1],
  quickOut: [0, 0, 0.2, 1]
} as const satisfies Record<string, Bezier>

export const duration = {
  instant: 0.1,
  fast: 0.15,
  base: 0.22,
  slow: 0.3,
  morph: 0.4,
  reveal: 0.8
} as const

export const spring = {
  snappy: { type: "spring", stiffness: 520, damping: 42, mass: 1 },
  smooth: { type: "spring", stiffness: 300, damping: 34, mass: 1 },
  bouncy: { type: "spring", stiffness: 420, damping: 22, mass: 0.9 },
  layout: { type: "spring", stiffness: 480, damping: 44, mass: 1 }
} as const satisfies Record<string, Transition>

export const transition = {
  morph: { duration: duration.morph, ease: ease.snappy },
  swift: { duration: duration.base, ease: ease.swift },
  fade: { duration: duration.fast, ease: "easeOut" }
} as const satisfies Record<string, Transition>

export function cssBezier(curve: Bezier): string {
  return `cubic-bezier(${curve.join(", ")})`
}
