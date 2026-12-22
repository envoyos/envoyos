/**
 * The time left to finish first setup or restore.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useState } from "react"

/**
 * Whether the setup window has closed. `remaining` is the time left in milliseconds when the page loaded, or
 * `undefined` when the window does not close.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSetupWindow(remaining: number | undefined) {
  const [expired, setExpired] = useState(false)

  useEffect(() => {
    if (remaining === undefined) return

    const timer = window.setTimeout(() => setExpired(true), remaining)

    return () => window.clearTimeout(timer)
  }, [remaining])

  return expired
}

/**
 * The status a closed setup window shows instead of the form's own.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export const setupClosed = { text: "Setup window closed. Reload this page for instructions to reopen it.", error: true }
