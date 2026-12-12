import { useMemo } from "react"

import { cn } from "@envoyos/tide-ui/lib/cn"
import { motion, type Transition } from "motion/react"

const START = { x: "0%" } as const
const END = { x: "100%" } as const

/** How far past its target a spring travels, as a fraction of the distance (damped oscillator). */
export function springOvershoot(spring: {
  readonly stiffness: number
  readonly damping: number
  readonly mass: number
}): number {
  const ratio = spring.damping / (2 * Math.sqrt(spring.stiffness * spring.mass))
  return ratio < 1 ? Math.exp((-Math.PI * ratio) / Math.sqrt(1 - ratio * ratio)) : 0
}

/** How far a cubic-bézier curve dips below its start and runs past its end, as fractions of the distance. */
export function curveReach(curve: readonly [number, number, number, number]): {
  readonly before: number
  readonly after: number
} {
  const [, y1, , y2] = curve
  let before = 0
  let after = 0
  for (let step = 0; step <= 100; step++) {
    const t = step / 100
    const y = 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t ** 2 * y2 + t ** 3
    before = Math.max(before, -y)
    after = Math.max(after, y - 1)
  }
  return { before, after }
}

/**
 * A pill track with a ball that plays a transition between its two ends. The ball moves a span
 * measured in percent of its own width, so it lands exactly on the track's end at any width. A
 * curve or spring that runs past an end gets that much room on that side, so its extreme touches
 * the end instead of leaving the track. `replay` starts every mount from the start, for one-shot
 * demos remounted with a key.
 */
export function Track({
  on,
  transition,
  before = 0,
  after = 0,
  replay = false,
  className,
  ballClassName
}: {
  readonly on: boolean
  readonly transition: Transition
  readonly before?: number
  readonly after?: number
  readonly replay?: boolean
  readonly className?: string
  readonly ballClassName?: string
}) {
  // The ball (20px) moves inside 6px padding, so its path is the track width minus 32px.
  const span = useMemo(() => {
    const scale = 1 / (1 + before + after)
    return {
      left: `calc(6px + (100% - 32px) * ${before * scale})`,
      width: `calc((100% - 32px) * ${scale})`
    }
  }, [before, after])
  return (
    <span className={cn("relative block h-8 rounded-full", className)}>
      <motion.span
        className="absolute inset-y-1.5"
        style={span}
        initial={replay ? START : false}
        animate={on ? END : START}
        transition={transition}
      >
        <span className={cn("block size-5 rounded-full shadow-knob", ballClassName)} />
      </motion.span>
    </span>
  )
}
