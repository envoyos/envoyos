// Placing a draft without dragging it: a slot picked with the arrow keys (or a tap on the grid), then scheduled.

import { addDays, isSameDay } from "date-fns"

import { atMinutes, minutesOfDay } from "./layout.ts"

/** The visible hours and the step the arrow keys move by. */
export interface PlacementGrid {
  readonly dayStartHour: number
  readonly dayEndHour: number
  readonly snapMinutes: number
}

/** Where a placement starts: the next step after `now` when today is shown and has room left, else 09:00 (or the first visible hour) on the first day shown. */
export const firstSlot = (days: ReadonlyArray<Date>, now: Date, grid: PlacementGrid): Date => {
  const last = grid.dayEndHour * 60 - grid.snapMinutes
  const next = Math.ceil((minutesOfDay(now) + 1) / grid.snapMinutes) * grid.snapMinutes
  const today = days.find((day) => isSameDay(day, now))
  if (today && next <= last) return atMinutes(today, Math.max(next, grid.dayStartHour * 60))
  return atMinutes(days[0] ?? now, Math.min(Math.max(9 * 60, grid.dayStartHour * 60), last))
}

const STEPS: Readonly<Record<string, { readonly minutes: number } | { readonly days: number }>> = {
  ArrowUp: { minutes: -1 },
  ArrowDown: { minutes: 1 },
  ArrowLeft: { days: -1 },
  ArrowRight: { days: 1 }
}

/**
 * The slot an arrow key moves `slot` to: up and down a step within the visible hours, left and right a day at the
 * same time. `null` for any other key, or a step past the first or last visible slot.
 */
export const stepSlot = (slot: Date, key: string, grid: PlacementGrid): Date | null => {
  const step = STEPS[key]
  if (!step) return null
  if ("days" in step) return addDays(slot, step.days)
  const minutes = minutesOfDay(slot) + step.minutes * grid.snapMinutes
  if (minutes < grid.dayStartHour * 60 || minutes > grid.dayEndHour * 60 - grid.snapMinutes) return null
  return atMinutes(slot, minutes)
}
