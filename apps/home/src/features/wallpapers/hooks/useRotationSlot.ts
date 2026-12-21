/**
 * A clock that ticks only when a wallpaper rotation reaches its next slot.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useState } from "react"

import { nextRotation } from "../model/rotation.ts"

// Browsers fire a longer timeout at once, so a later boundary waits in steps of this size.
const longestTimeout = 2 ** 31 - 1

/**
 * Returns the time of the current slot. It sets one timeout to the next boundary and updates only when that
 * boundary passes, including after a sleeping tab returns through `pageshow` or `focus`.
 * @internal
 */
export function useRotationSlot(rule: Parameters<typeof nextRotation>[1]) {
  const [now, setNow] = useState(() => new Date())
  const next = nextRotation(now, rule)

  useEffect(() => {
    const update = () => {
      if (Date.now() >= next) setNow(new Date())
    }
    const timer = Number.isFinite(next)
      ? setTimeout(() => setNow(new Date()), Math.min(Math.max(0, next - Date.now()), longestTimeout))
      : undefined

    window.addEventListener("pageshow", update)
    window.addEventListener("focus", update)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("pageshow", update)
      window.removeEventListener("focus", update)
    }
  }, [next])

  return now
}
