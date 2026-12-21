/**
 * A clock for countdowns and relative times.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"

import { nowAtom } from "../atoms/refreshPolicy.ts"

/**
 * The current time in Unix milliseconds. It ticks once a second while the page is visible and stops while it is
 * hidden, so a background tab renders nothing.
 *
 * ```tsx
 * import { useNow } from "./hooks/useNow.ts"
 *
 * function Countdown({ until }: { until: number }) {
 *   const now = useNow()
 *   return <span>{Math.max(0, Math.ceil((until - now) / 1000))} s</span>
 * }
 * ```
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useNow() {
  return useAtomValue(nowAtom)
}
