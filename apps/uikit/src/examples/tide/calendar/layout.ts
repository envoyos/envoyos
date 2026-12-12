// Adapted from calendarcn (src/lib/event-utils.ts: snapToGrid, assignColumns, calculatePositionedEvents,
// formatHourLabel, formatNowLineTime), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// tide's posts are instants, not ranges: every block is drawn `BLOCK_MINUTES` tall from its time, and overlapping
// blocks sit side by side the way calendarcn lays out overlapping events.

import { isSameDay, startOfDay } from "date-fns"

/** How tall a block is drawn, in minutes: a post has no length, so this is only room for its text. */
export const BLOCK_MINUTES = 30

/** The least height a block is drawn at, in pixels: room for its time over two lines of its text. */
export const BLOCK_MIN_HEIGHT = 56

/** The minutes a block covers at `hourHeight` pixels an hour: `BLOCK_MINUTES`, or more where that is too short to read. */
export const blockMinutesAt = (hourHeight: number): number =>
  Math.max(BLOCK_MINUTES, (BLOCK_MIN_HEIGHT / hourHeight) * 60)

/** A block to lay out: its id and its time on the calendar's clock. */
export interface Placeable {
  readonly id: string
  readonly start: Date
}

/** A block's place in its day column: `top` and `height` are percentages of the visible hours, as are `left` and `width` of the column. */
export interface Positioned<A extends Placeable> {
  readonly item: A
  readonly top: number
  readonly height: number
  readonly left: number
  readonly width: number
  readonly column: number
}

/** Rounds a minute offset to the nearest `snapMinutes` step. */
export const snapToGrid = (minutes: number, snapMinutes: number): number =>
  Math.round(minutes / snapMinutes) * snapMinutes

/** Minutes since midnight on the clock. */
export const minutesOfDay = (date: Date): number => date.getHours() * 60 + date.getMinutes()

/** `minutes` after midnight on `day`, by the clock. */
export const atMinutes = (day: Date, minutes: number): Date =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes)

const overlap = (a: Placeable, b: Placeable, blockMinutes: number) =>
  Math.abs(a.start.getTime() - b.start.getTime()) < blockMinutes * 60_000

/** Groups blocks that overlap (directly or through a chain), then gives each the first column it fits in. */
const assignColumns = (items: ReadonlyArray<Placeable>, blockMinutes: number) => {
  const sorted = [...items].sort((a, b) => a.start.getTime() - b.start.getTime() || a.id.localeCompare(b.id))
  const assignments = new Map<string, { column: number; columns: number }>()

  let group: Array<Placeable> = []
  let columns: Array<Array<Placeable>> = []
  const close = () => {
    for (const item of group) {
      const assignment = assignments.get(item.id)
      if (assignment) assignment.columns = columns.length
    }
    group = []
    columns = []
  }

  for (const item of sorted) {
    if (group.length > 0 && !group.some((other) => overlap(other, item, blockMinutes))) close()
    group.push(item)
    const free = columns.findIndex((column) => !column.some((other) => overlap(other, item, blockMinutes)))
    if (free === -1) {
      columns.push([item])
      assignments.set(item.id, { column: columns.length - 1, columns: 0 })
    } else {
      columns[free]!.push(item)
      assignments.set(item.id, { column: free, columns: 0 })
    }
  }
  close()
  return assignments
}

/**
 * The blocks of `day` placed in its column, between `dayStartHour` and `dayEndHour`. Overlapping blocks cascade: each
 * one overlaps the next by 8% of the column, the last keeps `rightGap` percent free so the column can still be
 * pressed. Each block covers `blockMinutes` (see `blockMinutesAt`), and blocks closer than that overlap.
 */
export const positionBlocks = <A extends Placeable>(
  items: ReadonlyArray<A>,
  day: Date,
  dayStartHour: number,
  dayEndHour: number,
  rightGap = 8,
  blockMinutes = BLOCK_MINUTES
): ReadonlyArray<Positioned<A>> => {
  const dayStart = startOfDay(day)
  const visibleStart = dayStartHour * 60
  const visibleMinutes = dayEndHour * 60 - visibleStart
  const ofDay = items.filter((item) => {
    if (!isSameDay(item.start, dayStart)) return false
    const minutes = minutesOfDay(item.start)
    return minutes >= visibleStart && minutes < dayEndHour * 60
  })
  const assignments = assignColumns(ofDay, blockMinutes)
  const overlapAmount = 8

  return ofDay.map((item) => {
    const { column, columns } = assignments.get(item.id) ?? { column: 0, columns: 1 }
    // A block near the end of the day keeps its full height inside the visible hours
    const minutes = Math.min(minutesOfDay(item.start), dayEndHour * 60 - blockMinutes)
    const top = ((minutes - visibleStart) / visibleMinutes) * 100
    const height = (blockMinutes / visibleMinutes) * 100
    if (columns <= 1) return { item, top, height, left: 0, width: 100 - rightGap, column: 0 }
    const width = (100 - rightGap + overlapAmount * (columns - 1)) / columns
    const left = column * (width - overlapAmount)
    return { item, top, height, left, width: column === columns - 1 ? 100 - rightGap - left : width, column }
  })
}

/** An hour (0–24) for the time axis: "09:00" on a 24-hour clock, "9 AM" on a 12-hour one. */
export const hourLabel = (hour: number, hourCycle: 12 | 24): string => {
  if (hourCycle === 24) return `${String(hour % 24).padStart(2, "0")}:00`
  const onClock = hour % 12 === 0 ? 12 : hour % 12
  return `${onClock} ${hour % 24 < 12 ? "AM" : "PM"}`
}

/** A time of day from minutes since midnight: "17:48", or "5:48 PM" on a 12-hour clock. */
export const timeLabel = (minutes: number, hourCycle: 12 | 24): string => {
  const hour = Math.floor(minutes / 60) % 24
  const minute = String(minutes % 60).padStart(2, "0")
  if (hourCycle === 24) return `${String(hour).padStart(2, "0")}:${minute}`
  const onClock = hour % 12 === 0 ? 12 : hour % 12
  return `${onClock}:${minute} ${hour < 12 ? "AM" : "PM"}`
}

/** How far the hours zoom in from the height that fits the screen: up to two and a half times, about half-hour rows. */
export const ZOOM_RANGE = { min: 1, max: 2.5 } as const

/** `zoom` kept inside `ZOOM_RANGE`. */
export const clampZoom = (zoom: number): number => Math.min(ZOOM_RANGE.max, Math.max(ZOOM_RANGE.min, zoom))

/**
 * The scroll offset that keeps the time under `anchor` (px from the scroller's top) in place when an hour grows from
 * `from` to `to` pixels.
 */
export const zoomedScroll = (scrollTop: number, anchor: number, from: number, to: number): number =>
  Math.max(0, ((scrollTop + anchor) * to) / from - anchor)
