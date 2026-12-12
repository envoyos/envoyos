// Adapted from calendarcn (src/components/week-view-grid.tsx), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// The hour-by-day grid: background lines, a column per day with its blocks, the ghost a dragged block leaves, the
// placeholder where it will land and the floating copy under the pointer. tide adds the quiet hours, a faint tint, the
// best hours tinted in their cells, a line between posts planned together, the spacing warning painted on the
// placeholder and on the neighbours it is too close to, and a draft placed without a pointer (its face drawn in the
// placeholder; a tap moves it).
// calendarcn's resize, drawing and people layers are gone: posts are instants.

import { isSameDay } from "date-fns"
import { motion, type MotionValue } from "motion/react"
import { type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject, useEffect, useMemo } from "react"
import { createPortal } from "react-dom"

import { cn } from "@envoyos/ui/lib/cn"
import { atMinutes, blockMinutesAt, minutesOfDay, positionBlocks } from "./layout.ts"
import { type CalendarLink, type LinkSegment, linkSegments } from "./links.ts"
import type { CalendarAccount } from "./model.ts"
import { blockColors, BlockFace, type BlockPost, DropPlaceholder, PostBlock } from "./post-block.tsx"
import type { Span } from "./rules.ts"
import { useDoubleClick } from "./use-double-click.ts"
import type { DragState } from "./use-post-drag.ts"

export interface GridDay {
  readonly date: Date
  readonly isToday: boolean
}

/** What a drag in progress looks like on the grid: the rules read at its target. */
export interface DragLook {
  readonly drag: DragState
  readonly x: MotionValue<number>
  readonly y: MotionValue<number>
  /** The block under the pointer, at its target time. */
  readonly post: BlockPost
  readonly warn: boolean
  readonly quiet: boolean
  /** The neighbours the target is too close to. */
  readonly tooClose: ReadonlySet<string>
  /** Why the spot is amber or resists, in a word or two. */
  readonly note: string | undefined
  /** Placed from the keyboard or by taps: no copy under a pointer, the face drawn where it lands. */
  readonly placing: boolean
}

interface Geometry {
  readonly hourHeight: number
  readonly dayStartHour: number
  readonly dayEndHour: number
  readonly hourCycle: 12 | 24
}

const NO_COLOR = "var(--color-icon)"
/** From this hour height (px) on, each hour shows its half-hour line. */
const HALF_HOUR_LINES = 96

type BlockHandlers = {
  readonly onBlockPointerDown: (event: PointerEvent<HTMLElement>, post: BlockPost) => void
  readonly onBlockClick: (event: MouseEvent<HTMLElement>, post: BlockPost) => void
  readonly onBlockKeyDown: (event: KeyboardEvent<HTMLElement>, post: BlockPost) => void
}

export function WeekViewGrid({
  days,
  hourHeight,
  dayStartHour,
  dayEndHour,
  snapMinutes,
  hourCycle,
  blocks,
  accounts,
  quiet,
  columnWidth,
  dragLook,
  settled,
  refused,
  columnsRef,
  onBlockPointerDown,
  onBlockClick,
  onBlockKeyDown,
  onSlotDoubleClick,
  onSlotClick,
  shade,
  links
}: Geometry & BlockHandlers & {
  readonly days: ReadonlyArray<GridDay>
  readonly snapMinutes: number
  readonly blocks: ReadonlyArray<BlockPost>
  readonly accounts: ReadonlyMap<string, CalendarAccount>
  readonly quiet: ReadonlyArray<Span>
  readonly columnWidth: number
  readonly dragLook: DragLook | null
  readonly settled: ReadonlyMap<string, number>
  readonly refused: ReadonlyMap<string, number>
  readonly columnsRef: RefObject<HTMLDivElement | null>
  readonly onSlotDoubleClick: (start: Date) => void
  /** Set while a draft is placed: a single click on a slot moves it there. */
  readonly onSlotClick?: ((start: Date) => void) | undefined
  /** How good an hour of a day is to post, 0 to 1: its cell is tinted that much. */
  readonly shade?: ((day: Date, hour: number) => number) | undefined
  /** Posts planned together: a thin line joins their blocks. */
  readonly links?: ReadonlyArray<CalendarLink> | undefined
}) {
  const isDoubleClick = useDoubleClick()
  const hours = dayEndHour - dayStartHour
  const geometry = useMemo(() => ({ hourHeight, dayStartHour, dayEndHour, hourCycle }), [
    hourHeight,
    dayStartHour,
    dayEndHour,
    hourCycle
  ])
  const dragging = dragLook?.drag.dragging === true ? dragLook : null

  const size = useMemo(() => ({ height: hours * hourHeight }), [hours, hourHeight])
  const lines = useMemo(() => ({
    gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${hours}, ${hourHeight}px)`
  }), [days.length, hours, hourHeight])
  const columns = useMemo(() => ({ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }), [days.length])
  const segments = useMemo(
    () =>
      links === undefined || links.length === 0 ? [] : linkSegments(links, days.map((day) => day.date), blocks, {
        dayStartHour,
        dayEndHour,
        blockMinutes: blockMinutesAt(hourHeight),
        rightGap: days.length === 1 ? 2 : 8
      }),
    [blocks, dayEndHour, dayStartHour, days, hourHeight, links]
  )

  // A double-click on empty column space (not on a block) opens the slot picker there; while a draft is placed, one
  // click moves it. Listened to natively: the columns are not controls, and every block and draft has its own keyboard
  // path.
  useEffect(() => {
    const element = columnsRef.current
    if (!element) return undefined
    const onClick = (event: globalThis.MouseEvent) => {
      const column = event.target instanceof HTMLElement ? event.target : null
      const day = column?.dataset["day"]
      if (!column || day === undefined) return
      if (!onSlotClick && !isDoubleClick(event as unknown as MouseEvent)) return
      const raw = dayStartHour * 60 + ((event.clientY - column.getBoundingClientRect().top) / hourHeight) * 60
      const minutes = Math.max(
        dayStartHour * 60,
        Math.min(Math.floor(raw / snapMinutes) * snapMinutes, dayEndHour * 60 - snapMinutes)
      )
      ;(onSlotClick ?? onSlotDoubleClick)(atMinutes(new Date(Number(day)), minutes))
    }
    element.addEventListener("click", onClick)
    return () => element.removeEventListener("click", onClick)
  }, [columnsRef, isDoubleClick, dayStartHour, dayEndHour, hourHeight, snapMinutes, onSlotDoubleClick, onSlotClick])

  return (
    <div ref={columnsRef} className="relative min-w-0 flex-1 select-none" style={size}>
      <div aria-hidden="true" className="absolute inset-0 grid" style={lines}>
        {Array.from({ length: hours }, (_, hour) =>
          days.map((day) => (
            <HourCell
              key={`${day.date.getTime()}-${hour}`}
              share={shade?.(day.date, dayStartHour + hour) ?? 0}
              halves={hourHeight >= HALF_HOUR_LINES}
            />
          )))}
      </div>

      <div className="absolute inset-0 grid" style={columns}>
        {days.map((day) => (
          <DayColumn
            key={day.date.getTime()}
            day={day.date}
            single={days.length === 1}
            geometry={geometry}
            blocks={blocks}
            accounts={accounts}
            quiet={quiet}
            dragging={dragging}
            settled={settled}
            refused={refused}
            onBlockPointerDown={onBlockPointerDown}
            onBlockClick={onBlockClick}
            onBlockKeyDown={onBlockKeyDown}
          />
        ))}
      </div>

      {segments.length === 0 || dragging !== null ? null : <LinkLayer segments={segments} />}

      {dragging && !dragging.placing ?
        (
          <FloatingCopy
            look={dragging}
            width={Math.max(columnWidth * 0.92, 120)}
            height={(blockMinutesAt(hourHeight) / 60) * hourHeight}
            hourCycle={hourCycle}
            color={accounts.get(dragging.post.accountId)?.color ?? NO_COLOR}
          />
        ) :
        null}
    </div>
  )
}

function DayColumn({
  day,
  single,
  geometry,
  blocks,
  accounts,
  quiet,
  dragging,
  settled,
  refused,
  onBlockPointerDown,
  onBlockClick,
  onBlockKeyDown
}: BlockHandlers & {
  readonly day: Date
  readonly single: boolean
  readonly geometry: Geometry
  readonly blocks: ReadonlyArray<BlockPost>
  readonly accounts: ReadonlyMap<string, CalendarAccount>
  readonly quiet: ReadonlyArray<Span>
  readonly dragging: DragLook | null
  readonly settled: ReadonlyMap<string, number>
  readonly refused: ReadonlyMap<string, number>
}) {
  const { dayEndHour, dayStartHour, hourCycle, hourHeight } = geometry
  const visibleMinutes = (dayEndHour - dayStartHour) * 60
  const percent = (minutes: number) => `${(minutes / visibleMinutes) * 100}%`
  const blockMinutes = blockMinutesAt(hourHeight)
  const placed = positionBlocks(blocks, day, dayStartHour, dayEndHour, single ? 2 : 8, blockMinutes)
  const blockHeight = (blockMinutes / 60) * hourHeight
  const target = dragging?.drag.target.kind === "grid" && isSameDay(dragging.drag.target.start, day) ?
    dragging.drag.target.start :
    null

  return (
    <div data-day={day.getTime()} className="relative h-full">
      {quiet.map((span) => (
        <QuietShade
          key={span.from}
          top={percent(span.from - dayStartHour * 60)}
          height={percent(span.to - span.from)}
        />
      ))}

      {placed.map(({ column, height, item: post, left, top, width }) => (
        <PostBlock
          key={post.id}
          post={post}
          account={accounts.get(post.accountId)}
          handle={accounts.get(post.accountId)?.handle ?? ""}
          color={accounts.get(post.accountId)?.color ?? NO_COLOR}
          top={`${top}%`}
          height={`calc(${height}% - 1px)`}
          left={`${left}%`}
          width={`${width}%`}
          layer={1 + column}
          ghost={dragging?.drag.item.id === post.id}
          warn={dragging?.tooClose.has(post.id) === true}
          settled={settled.get(post.id) ?? 0}
          refused={refused.get(post.id) ?? 0}
          expandable={dragging === null}
          hourCycle={hourCycle}
          onPointerDown={onBlockPointerDown}
          onClick={onBlockClick}
          onKeyDown={onBlockKeyDown}
        />
      ))}

      {target && dragging ?
        (
          <DropPlaceholder
            color={accounts.get(dragging.post.accountId)?.color ?? NO_COLOR}
            top={percent(Math.min(minutesOfDay(target), dayEndHour * 60 - blockMinutes) - dayStartHour * 60)}
            height={blockHeight}
            width={single ? "98%" : "92%"}
            warn={dragging.warn}
          >
            {dragging.placing ?
              (
                <BlockFace
                  post={dragging.post}
                  account={accounts.get(dragging.post.accountId)}
                  look="dragging"
                  warn={dragging.warn}
                  quiet={dragging.quiet}
                  note={dragging.note}
                  hourCycle={hourCycle}
                />
              ) :
              undefined}
          </DropPlaceholder>
        ) :
        null}
    </div>
  )
}

/** The lines between linked blocks, over the grid and under nothing the pointer needs: a muted dashed stroke. */
function LinkLayer({ segments }: { readonly segments: ReadonlyArray<LinkSegment> }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 z-[2] size-full overflow-visible text-fg-subtle"
    >
      {segments.map((segment) => (
        <line
          key={segment.key}
          x1={segment.x1}
          y1={segment.y1}
          x2={segment.x2}
          y2={segment.y2}
          stroke="currentColor"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}

// The strongest tint, at the best hour: enough to see the shape of the day, faint enough to read every block over.
const SHADE_MAX = 14

/** An hour's cell in the background: its lines, and its tint for how good the hour is (in the cell, so nothing moves). */
function HourCell({ share, halves }: { readonly share: number; readonly halves: boolean }) {
  const tint = Math.round(Math.min(1, Math.max(0, share)) * SHADE_MAX)
  const style = useMemo(
    () => tint === 0 ? undefined : { background: `color-mix(in srgb, var(--color-chart-1) ${tint}%, transparent)` },
    [tint]
  )
  return (
    <div
      style={style}
      className={cn(
        "border-b border-l border-hairline",
        halves &&
          "relative after:absolute after:inset-x-0 after:top-1/2 after:border-t after:border-dashed after:border-hairline"
      )}
    />
  )
}

function QuietShade({ top, height }: { readonly top: string; readonly height: string }) {
  const style = useMemo(() => ({ top, height }), [top, height])
  return <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bg-hover" style={style} />
}

/** The copy under the pointer: it lifts (raised shadow, 2% larger) and follows the pointer 1:1. */
function FloatingCopy({
  look,
  width,
  height,
  hourCycle,
  color
}: {
  readonly look: DragLook
  readonly width: number
  readonly height: number
  readonly hourCycle: 12 | 24
  readonly color: string
}) {
  const style = useMemo(() => ({ ...blockColors(color), x: look.x, y: look.y, width, height }), [
    color,
    look.x,
    look.y,
    width,
    height
  ])
  const lift = useMemo(() => ({ scale: look.drag.returning ? 1 : 1.02 }), [look.drag.returning])
  return createPortal(
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-[60] cursor-grabbing overflow-hidden rounded-[6px] shadow-raised"
      animate={lift}
      style={style}
    >
      <BlockFace
        post={look.post}
        look="dragging"
        warn={look.warn}
        quiet={look.quiet}
        note={look.note}
        hourCycle={hourCycle}
      />
    </motion.div>,
    document.body
  )
}
