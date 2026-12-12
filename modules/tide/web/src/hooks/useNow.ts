import { useState } from "react"
import { useInterval } from "usehooks-ts"

/** The current time, read again every `everyMs`: for countdowns and "5 minutes ago" that stay true while shown. */
export function useNow(everyMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useInterval(() => setNow(Date.now()), everyMs)
  return now
}
