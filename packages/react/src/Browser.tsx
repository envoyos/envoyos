/**
 * Browser state shared by app shells.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"
import { useEventListener, useInterval } from "usehooks-ts"

/**
 * Update the displayed date every interval in milliseconds and on tab resume.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useNow(interval: number) {
  const [now, setNow] = useState(() => new Date())
  const update = () => setNow(new Date())

  useInterval(update, interval)
  useEventListener("pageshow", update)
  useEventListener("focus", update)

  return now
}

/**
 * A browser connectivity hint for offline UI. The server may still be unreachable.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useOnline() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine)

  useEventListener("online", () => setOnline(true))
  useEventListener("offline", () => setOnline(false))

  return online
}
