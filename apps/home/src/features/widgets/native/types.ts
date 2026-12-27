/**
 * Settings and visibility for a single Home widget.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useState } from "react"

import type { Widget } from "../../home/model/widgets.ts"

/** @internal */
export interface NativeProps {
  kind: string
  instance: string
  size: string
  settings: Record<string, string>
  save: (settings: Record<string, string>) => void
  sample: boolean
  active: boolean
  preview: boolean
  items: ReadonlyArray<Widget>
  onConfigure: () => void
}

/** @internal */
export function useClock(active: boolean, period = 30000, until = Infinity) {
  const [now, set] = useState(() => new Date())

  useEffect(() => {
    if (!active) return
    // Align wall clocks with civil minute boundaries, and timers with their deadline.
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      const current = new Date()
      set(current)
      const remaining = until - current.getTime()
      if (remaining <= 0) return
      const delay = Number.isFinite(remaining) ? remaining % period || period : period - current.getTime() % period
      timer = setTimeout(tick, delay)
    }
    tick()

    return () => clearTimeout(timer)
  }, [active, period, until])

  return now
}

/** @internal */
export function bounded(value: string, min: number, max: number, initial: number) {
  const n = Number(value)

  return value?.trim() && Number.isFinite(n) && n >= min && n <= max ? n : initial
}

/**
 * The digital clock's own choice, "24" or "12". Without one it follows the owner's clock.
 * @internal
 */
export const clockOf = (choice: string | undefined) => choice === "24" ? "h23" : choice === "12" ? "h12" : undefined
