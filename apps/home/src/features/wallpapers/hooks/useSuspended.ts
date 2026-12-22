/**
 * Stop frame production for hidden tabs and reduced motion, including the first paint.
 * @stability unstable
 * @since 0.0.1
 */
import { useMediaQuery } from "@envoyos/ui/media-query"
import { useSyncExternalStore } from "react"

function subscribe(change: () => void) {
  document.addEventListener("visibilitychange", change)
  return () => document.removeEventListener("visibilitychange", change)
}

/** @internal */
export function useSuspended() {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)")
  const hidden = useSyncExternalStore(subscribe, () => document.hidden)

  return hidden || reduced
}
