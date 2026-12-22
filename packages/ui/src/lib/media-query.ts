/**
 * Subscribe a component to a CSS media query. One-shot checks inside event handlers should keep calling
 * `matchMedia(query).matches` directly.
 * @stability unstable
 * @since 0.0.1
 */
import { useCallback, useSyncExternalStore } from "react"

const serverSnapshot = () => false

/**
 * Whether `query` matches, re-rendering when it changes. It reads `false` during server rendering.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((change: () => void) => {
    const media = matchMedia(query)
    media.addEventListener("change", change)

    return () => media.removeEventListener("change", change)
  }, [query])
  const snapshot = useCallback(() => matchMedia(query).matches, [query])

  return useSyncExternalStore(subscribe, snapshot, serverSnapshot)
}
