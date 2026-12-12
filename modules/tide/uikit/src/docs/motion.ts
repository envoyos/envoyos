import { ease } from "@envoyos/tide-ui/lib/motion"

/** Spread onto a motion element: fades and lifts in on mount. */
export const FADE_UP = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, ease: ease.snappy }
} as const

export const FADE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.15 }
} as const

export const ICON_SWAP = {
  initial: { opacity: 0, scale: 0.5, filter: "blur(2px)" },
  animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, scale: 0.5, filter: "blur(2px)" },
  transition: { type: "spring", stiffness: 600, damping: 30 }
} as const

export const SPRING_PILL = { type: "spring", stiffness: 520, damping: 42 } as const

export const ROTATE_SPRING = { type: "spring", stiffness: 500, damping: 34 } as const

export function staggered(index: number) {
  return {
    ...FADE_UP,
    transition: { ...FADE_UP.transition, delay: Math.min(index * 0.02, 0.5) }
  } as const
}
