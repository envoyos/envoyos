/**
 * Wrappers that animate size and content changes between steps of a flow.
 * @stability unstable
 * @since 0.0.1
 */
import { AnimatePresence, m, useReducedMotion, type Variants } from "motion/react"
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react"

import { cn } from "./lib/cn.ts"
import { KitMotion } from "./lib/lazy-motion.tsx"
import { INSTANT, transition } from "./lib/motion.ts"

/**
 * Animates its own height to whatever its children measure, so a tray grows and shrinks between steps.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
    <KitMotion>
      <m.div
        className={cn("relative overflow-hidden", className)}
        initial={false}
        animate={target}
        transition={reduced ? INSTANT : transition.morph}
      >
        <div ref={inner}>{children}</div>
      </m.div>
    </KitMotion>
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

/**
 * Use a negative direction for back navigation.
 * @stability unstable
 * @category components
 * @since 0.0.1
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
    <KitMotion>
      <AnimatePresence mode="popLayout" initial={false} custom={direction}>
        <m.div
          key={id}
          custom={direction}
          variants={reduced ? still : swap}
          initial="enter"
          animate="center"
          exit="exit"
          className={cn("relative", className)}
        >
          {children}
        </m.div>
      </AnimatePresence>
    </KitMotion>
  )
}
