import { useCallback, useEffect, useRef } from "react"

// A read that never comes (the refetch failed, the post went off screen) stops waiting after this; what is on screen
// then shows the server's answer as it was last read.
const GIVE_UP_MS = 8_000

interface Waiter<A> {
  readonly holds: (value: A) => boolean
  readonly done: () => void
}

/**
 * Waits for `value` to show a change: `held(holds)` resolves once `holds(value)` is true for a value given since (or
 * at once if it is already). The calendar keeps a move on screen until this, so the block never jumps back to its old
 * time between the server's answer and the week read again.
 */
export function useHeld<A>(value: A): (holds: (value: A) => boolean) => Promise<void> {
  const latest = useRef(value)
  const waiters = useRef(new Set<Waiter<A>>())

  useEffect(() => {
    latest.current = value
    for (const waiter of waiters.current) {
      if (!waiter.holds(value)) continue
      waiters.current.delete(waiter)
      waiter.done()
    }
  }, [value])

  return useCallback((holds: (value: A) => boolean) =>
    new Promise<void>((resolve) => {
      if (holds(latest.current)) return resolve()
      const waiter = { holds, done: resolve }
      waiters.current.add(waiter)
      setTimeout(() => {
        if (waiters.current.delete(waiter)) resolve()
      }, GIVE_UP_MS)
    }), [])
}
