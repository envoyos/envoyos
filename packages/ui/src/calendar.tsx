/**
 * A month calendar for picking a date or a range, with the shared body that date pickers reuse.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Calendar as CalendarRoot,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks
} from "@ui-sdk/react/calendar"
import { type ComponentProps, type ReactNode, useCallback, useState } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { ChevronLeftIcon, ChevronRightIcon } from "./icons.tsx"
import { cn } from "./lib/cn.ts"

type RootProps = ComponentProps<typeof CalendarRoot>

/**
 * Props for `Calendar`. Every other prop passes through to the calendar root.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type CalendarProps = Omit<RootProps, "className" | "children"> & {
  readonly className?: string
  /** Drop the card surface, for use inside a popup. */
  readonly bare?: boolean
}

function calendarGridClass(range: boolean) {
  return cn(
    "col-span-3 border-separate border-spacing-y-2 pointer-coarse:border-spacing-y-0.5",
    range ? "border-spacing-x-0 pointer-fine:[&_td]:w-[34px]" : "border-spacing-x-2 pointer-coarse:border-spacing-x-0"
  )
}

const navButton =
  "grid size-7 pointer-coarse:size-9 place-items-center rounded-sm text-icon-strong outline-none transition-[background-color,color] duration-150 hover:duration-0 hover:bg-hover hover:text-ink active:bg-pressed focus-ring data-disabled:pointer-events-none data-disabled:opacity-30"

/**
 * Days sit on state layers, so they read the same on a card or inside a popover. Range ends are ink
 * circles joined by a pressed-layer band; today is accent-600 (it must read on the range band too) with a dot that follows the text colour.
 * The pick fades in rather than popping, so paging months and first render stay still.
 */
const dayClass = [
  "relative table-cell size-[26px] rounded-full p-0 pointer-coarse:size-9 text-center align-middle text-xs font-normal tabular outline-none select-none",
  "transition-[background-color,color] duration-150 hover:duration-0 hover:bg-hover active:bg-pressed focus-ring",
  "data-today:text-accent-600 data-today:after:absolute data-today:after:bottom-0.5 data-today:after:left-1/2 data-today:after:size-1 data-today:after:-translate-x-1/2 data-today:after:rounded-full data-today:after:bg-current",
  "data-outside:text-fg-subtle data-disabled:pointer-events-none data-disabled:text-fg-faint",
  "data-unavailable:text-fg-faint data-unavailable:line-through data-unavailable:hover:bg-transparent",
  "data-range-middle:rounded-none data-range-middle:bg-pressed data-preview:bg-pressed",
  "data-selected:not-data-range-middle:bg-accent-solid data-selected:not-data-range-middle:text-white",
  "data-range-start:not-data-range-end:rounded-e-none data-range-end:not-data-range-start:rounded-s-none",
  // The band rounds off where a week wraps, so each row reads as its own segment.
  "data-range-middle:first:rounded-s-full data-range-middle:last:rounded-e-full data-range-start:last:rounded-e-full data-range-end:first:rounded-s-full"
].join(" ")

const weekdayClass =
  "table-cell h-[26px] w-[26px] p-0 pointer-coarse:w-9 text-center align-middle text-[12px] font-medium text-fg-subtle [&_abbr]:no-underline"

function renderWeekday(index: number) {
  return (
    <CalendarWeekday
      index={index}
      className={weekdayClass}
    />
  )
}

function renderDay(cell: { readonly date: string }) {
  return <CalendarDay value={cell.date} className={dayClass} />
}

const HEADING = {
  sm: "m-0 text-center text-[13px] font-semibold tracking-[-0.01em]",
  md: "m-0 text-center text-[15px] font-semibold tracking-[-0.01em]"
} as const

/**
 * The month arrows, the heading and the day grid that `Calendar` and `DatePickerContent` share. It renders four
 * cells for a three-column grid parent. `wrapGrid` wraps the day grid, so a calendar can slide it in when the month
 * changes.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CalendarBody({ range, size = "sm", wrapGrid }: {
  readonly range: boolean
  /** The heading size: `sm` on a card, `md` in a popup. */
  readonly size?: keyof typeof HEADING
  readonly wrapGrid?: (grid: ReactNode) => ReactNode
}) {
  const grid = (
    <CalendarGrid className={calendarGridClass(range)}>
      <CalendarWeekdays>{renderWeekday}</CalendarWeekdays>
      <CalendarWeeks>{renderDay}</CalendarWeeks>
    </CalendarGrid>
  )

  return (
    <>
      <CalendarPrevious className={navButton}>
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
      </CalendarPrevious>
      <CalendarHeading className={HEADING[size]} />
      <CalendarNext className={navButton}>
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </CalendarNext>
      {wrapGrid ? wrapGrid(grid) : grid}
    </>
  )
}

// The keyframes live in `styles/calendar.css`; the sign of the offset picks the side the month enters from.
const SLIDE = {
  [-1]: "animate-[calendar-slide_150ms_var(--ease-snappy)] [--calendar-from:-16px] motion-reduce:animate-none",
  1: "animate-[calendar-slide_150ms_var(--ease-snappy)] [--calendar-from:16px] motion-reduce:animate-none"
} as const

type Paging = { readonly month: string | undefined; readonly direction: -1 | 0 | 1 }

/**
 * Months slide in from the side you paged towards.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Calendar({
  className,
  bare = false,
  onMonthChange,
  onValueChange,
  ...props
}: CalendarProps) {
  // The month on screen and which side it paged in from, updated together.
  const [paging, setPaging] = useState<Paging>({ month: props.month ?? props.defaultMonth, direction: 0 })

  // A controlled month can change without `onMonthChange`, as a "Today" button does, so follow it here.
  if (props.month !== undefined && props.month !== paging.month) {
    setPaging({ month: props.month, direction: paging.month && props.month < paging.month ? -1 : 1 })
  }

  const changeMonth = useCallback<NonNullable<RootProps["onMonthChange"]>>(
    (next, details) => {
      setPaging((previous) => ({
        month: next,
        // The arrows say which way they page even before the first month is known.
        direction: details.reason === "previous-press" || (previous.month !== undefined && next < previous.month)
          ? -1
          : 1
      }))
      onMonthChange?.(next, details)
    },
    [onMonthChange]
  )

  const changeValue = useHapticHandler("selection", onValueChange)

  const { month, direction } = paging
  const slide = useCallback(
    (grid: ReactNode) => (
      <div key={month ?? "initial"} className={cn("col-span-3", direction !== 0 && SLIDE[direction])}>
        {grid}
      </div>
    ),
    [direction, month]
  )

  return (
    <CalendarRoot
      {...props}
      onMonthChange={changeMonth}
      onValueChange={changeValue}
      className={cn(
        "inline-grid grid-cols-[auto_1fr_auto] items-center gap-y-3 text-fg",
        !bare && "panel-surface rounded-xl bg-panel p-2.5 shadow-card",
        className
      )}
    >
      <CalendarBody range={props.mode === "range"} wrapGrid={slide} />
    </CalendarRoot>
  )
}
