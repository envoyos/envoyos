// Adapted from calendarcn (src/hooks/use-now.ts), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// calendarcn shares one minute-aligned timer through `useSyncExternalStore`; tide uses `usehooks-ts`'s interval and
// re-renders only when the minute on the calendar's clock changes.

import { useState } from "react"

import { useInterval } from "usehooks-ts"

import { toWallClock } from "./time-zone.ts"

const read = (timeZone: string | undefined) => {
  const now = toWallClock(new Date(), timeZone)
  now.setSeconds(0, 0)
  return now
}

/** The current minute on the clock of `timeZone` (the viewer's without one). */
export function useNow(timeZone: string | undefined): Date {
  const [now, setNow] = useState(() => read(timeZone))
  useInterval(() => {
    const next = read(timeZone)
    if (next.getTime() !== now.getTime()) setNow(next)
  }, 10_000)
  return now
}
