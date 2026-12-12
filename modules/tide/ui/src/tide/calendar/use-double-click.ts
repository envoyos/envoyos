// Adapted from calendarcn (src/hooks/use-double-click.ts), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn

import { type MouseEvent, useCallback, useRef } from "react"

/** Longest time (ms) between the two clicks: Notion Calendar's, shorter than most systems' setting. */
const INTERVAL_MS = 350

/** Furthest (px) the second click may land from the first. */
const DISTANCE_PX = 5

/**
 * Tells a double-click on empty grid space from a single one: two clicks within 350ms and 5px. The browser's own
 * `dblclick` also fires when the first click landed on a block beside the slot.
 */
export function useDoubleClick(): (event: MouseEvent) => boolean {
  const last = useRef<{ time: number; x: number; y: number } | null>(null)

  return useCallback((event: MouseEvent) => {
    const previous = last.current
    const double = previous !== null && event.timeStamp - previous.time <= INTERVAL_MS &&
      Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= DISTANCE_PX
    // A third click starts over: it is the first of the next pair
    last.current = double ? null : { time: event.timeStamp, x: event.clientX, y: event.clientY }
    return double
  }, [])
}
