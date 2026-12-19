/**
 * Stop frame production for hidden tabs and reduced motion, including the first paint.
 * @stability unstable
 * @since 0.0.1
 */
import { useSyncExternalStore } from "react"

function subscribe(change: () => void) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")

  document.addEventListener("visibilitychange", change)
  reduced.addEventListener("change", change)

  return () => {
    document.removeEventListener("visibilitychange", change)
    reduced.removeEventListener("change", change)
  }
}

function suspended() {
  return document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches
}

/** @internal */
export function useSuspended() {
  return useSyncExternalStore(subscribe, suspended)
}
