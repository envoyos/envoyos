// The status, asked of the background every second while a page is open, so counts move as X loads.
import { useCallback, useEffect, useState } from "react"
import { ask } from "./Messages.ts"
import type { Status } from "./Status.ts"

const REFRESH_MS = 1000

/** The latest status and the time it was read at ("2 minutes ago" is said against it), or `null` before the first. */
export const useStatus = () => {
  const [read, setRead] = useState<{ readonly status: Status; readonly now: number } | null>(null)

  useEffect(() => {
    let live = true
    const refresh = () =>
      ask({ type: "status" }).then((status) => {
        if (live && status !== null) setRead({ status, now: Date.now() })
      })
    void refresh()
    const timer = setInterval(refresh, REFRESH_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [])

  const update = useCallback((status: Status) => setRead({ status, now: Date.now() }), [])
  return [read, update] as const
}
