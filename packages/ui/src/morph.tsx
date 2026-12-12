import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react"

import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react"

import { cn } from "./lib/cn.ts"

const INSTANT = { duration: 0 } as const
// CSS's own `ease`, which ConnectKit uses for both the box and its pages.
const CSS_EASE = [0.25, 0.1, 0.25, 1] as const
// ConnectKit's box: height follows the page over 200ms.
const MORPH = { duration: 0.2, ease: CSS_EASE } as const

/** Animates its own height to whatever its children measure, so a tray grows and shrinks between steps. */
export function MorphHeight({
  children,
  className
}: {
  readonly children: ReactNode
  readonly className?: string
}) {
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | "auto">("auto")
  const reduced = useReducedMotion()

  useLayoutEffect(() => {
    const element = inner.current
    if (!element) {
      return undefined
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        setHeight(entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const target = useMemo(() => ({ height }), [height])

  return (
    <motion.div
      className={cn("relative overflow-hidden", className)}
      initial={false}
      animate={target}
      transition={reduced ? INSTANT : MORPH}
    >
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

const still: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: 0.12 } },
  exit: { opacity: 0, transition: { duration: 0.12 } }
}

// ConnectKit's page change, frame for frame: both pages crossfade over 200ms with CSS ease, the new one
// above the old. Forward, the new page grows in from 0.85 while the old one swells out to 1.1; back, the
// reverse. The old page leaves one frame late so the two never blank out together.
const PAGE = { duration: 0.2, ease: CSS_EASE } as const
const swap: Variants = {
  enter: (direction: number) => ({ opacity: 0, scale: direction >= 0 ? 0.85 : 1.1, zIndex: 2 }),
  center: { opacity: 1, scale: 1, zIndex: 2, transition: PAGE },
  exit: (direction: number) => ({
    opacity: 0,
    scale: direction >= 0 ? 1.1 : 0.85,
    zIndex: 1,
    transition: { ...PAGE, delay: direction >= 0 ? 1 / 60 : 0 }
  })
}

/**
 * ConnectKit's page change: the new view scales in as the old one scales away, both at once.
 * `direction` −1 reverses it for "back". Pair with `MorphHeight` for a tray.
 */
export function MorphSwap({
  id,
  direction = 1,
  children,
  className
}: {
  readonly id: string | number
  readonly direction?: number
  readonly children: ReactNode
  readonly className?: string
}) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence mode="popLayout" initial={false} custom={direction}>
      <motion.div
        key={id}
        custom={direction}
        variants={reduced ? still : swap}
        initial="enter"
        animate="center"
        exit="exit"
        className={cn("relative", className)}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}
