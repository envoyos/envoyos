// The time ranges a download offers, as epoch ms, both ends included.
import { startOfDay } from "../shared/Day.ts"

/** A download's range: the last hour, today, everything kept, or from one minute to another. */
export type RangeChoice = "hour" | "today" | "all" | "custom"

/** From when to when, in epoch ms, both included. */
export interface TimeRange {
  readonly from: number
  readonly to: number
}

/**
 * The range `choice` covers at `now` (`offsetMinutes`: the browser's offset to UTC). A custom range runs from the start
 * of its first minute to the end of its last; `undefined` when it is missing an end or ends before it starts.
 */
export const rangeOf = (
  choice: RangeChoice,
  now: number,
  offsetMinutes: number,
  custom: { readonly from: number | null; readonly to: number | null }
): TimeRange | undefined => {
  switch (choice) {
    case "hour":
      return { from: now - 3_600_000, to: now }
    case "today":
      return { from: startOfDay(now, offsetMinutes), to: now }
    case "all":
      return { from: 0, to: now }
    case "custom": {
      if (custom.from === null || custom.to === null || custom.to < custom.from) return undefined
      return { from: custom.from, to: custom.to + 59_999 }
    }
  }
}
