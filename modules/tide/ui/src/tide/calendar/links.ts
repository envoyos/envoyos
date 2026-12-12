// Linked posts on the week grid: two suggestions planned together (a post and its quote from another account), drawn
// as a thin line between their blocks.

import { type Placeable, positionBlocks } from "./layout.ts"

/** Two posts planned together, by their ids: the line joins them whichever comes first. */
export interface CalendarLink {
  readonly from: string
  readonly to: string
}

/** A line between two linked blocks, in percentages of the grid's width and of its visible hours. */
export interface LinkSegment {
  readonly key: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
}

/**
 * The lines between linked blocks on `days`, laid out as the grid lays out its blocks. On one day the line runs from
 * the first block's bottom to the second's top; across days, from the first's right edge to the second's left, at
 * their middles. A link with either block off the days or hours shown draws nothing.
 */
export const linkSegments = (
  links: ReadonlyArray<CalendarLink>,
  days: ReadonlyArray<Date>,
  blocks: ReadonlyArray<Placeable>,
  grid: {
    readonly dayStartHour: number
    readonly dayEndHour: number
    readonly blockMinutes: number
    readonly rightGap: number
  }
): ReadonlyArray<LinkSegment> => {
  const placed = new Map(
    days.flatMap((day, index) =>
      positionBlocks(blocks, day, grid.dayStartHour, grid.dayEndHour, grid.rightGap, grid.blockMinutes)
        .map((block) => [block.item.id, { day: index, ...block }] as const)
    )
  )
  const xOf = (block: { readonly day: number; readonly left: number; readonly width: number }, along: number) =>
    ((block.day + (block.left + block.width * along) / 100) / days.length) * 100
  return links.flatMap((link) => {
    const a = placed.get(link.from)
    const b = placed.get(link.to)
    if (a === undefined || b === undefined) return []
    const [first, second] = a.day < b.day || (a.day === b.day && a.top <= b.top) ? [a, b] : [b, a]
    const key = `${link.from}:${link.to}`
    if (first.day === second.day) {
      return [{ key, x1: xOf(first, 0.5), y1: first.top + first.height, x2: xOf(second, 0.5), y2: second.top }]
    }
    return [{
      key,
      x1: xOf(first, 1),
      y1: first.top + first.height / 2,
      x2: xOf(second, 0),
      y2: second.top + second.height / 2
    }]
  })
}
