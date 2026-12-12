import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react"

import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react"

import { cn } from "./lib/cn.ts"
import { transition } from "./lib/motion.ts"

const INSTANT = { duration: 0 } as const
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
      transition={reduced ? INSTANT : transition.morph}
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

const swap: Variants = {
  enter: (direction: number) => ({ opacity: 0, x: direction >= 0 ? 4 : -4 }),
  center: { opacity: 1, x: 0, transition: transition.swift },
  exit: { opacity: 0, transition: transition.fade }
}

/** Use a negative direction for back navigation. */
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
