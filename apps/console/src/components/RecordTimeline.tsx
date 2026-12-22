/**
 * Records on a calendar axis, or grouped by hour on narrow screens.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { IconButton } from "@envoyos/ui/icon-button"
import { CalendarIcon, ChevronDownIcon, PanelLeftIcon, XIcon } from "@envoyos/ui/icons"
import { useMediaQuery } from "@envoyos/ui/media-query"
import { useHotkey } from "@tanstack/react-hotkeys"
import { type ReactNode, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react"

import type { Column } from "../lib/collection.ts"
import { type DisplayRecord, keyedRows } from "../lib/displayRecord.ts"
import { calendar, type Scale, scales } from "../lib/timeline.ts"

type Tick = ReturnType<typeof calendar>["ticks"][number]

interface Item<Row> {
  readonly key: string
  readonly row: Row
  readonly when: Date | undefined
  readonly name: string
}

// Rough text widths at the axis's 11px size, enough to tell whether two labels would touch.
const labelWidth = (text: string) => text.length * 6.5 + 8
const headingWidth = (text: string) => text.length * 7.5 + 12

/**
 * Drop each tick label or heading that would overlap the one before it, run into the record list, or cover the
 * today marker.
 */
function legible(ticks: ReadonlyArray<Tick>, today: number) {
  let labelEnd = 0
  let headingEnd = -Infinity

  return ticks.map((tick) => {
    const half = labelWidth(tick.label) / 2
    const label = tick.label !== "" && tick.x - half >= labelEnd && Math.abs(tick.x - today) > 46
      ? tick.label
      : ""
    const heading = tick.heading !== "" && tick.x >= headingEnd ? tick.heading : ""

    if (label) labelEnd = tick.x + half
    if (heading) headingEnd = tick.x + headingWidth(heading)

    return { x: tick.x, label, heading }
  })
}

// Zone offsets are whole minutes, so the hour starts this many minutes and seconds before `at` on the owner's clock.
function hourStart(at: Date, format: Format) {
  return at.getTime() - format.minuteOfDay(at) % 60 * 60_000 - at.getTime() % 60_000
}

/** Records grouped by the hour they happened, in list order, for narrow screens. */
function byHour<Row>(items: ReadonlyArray<Item<Row>>, format: Format, now: Date) {
  const groups = new Map<string, { heading: string; items: Array<Item<Row>> }>()

  for (const item of items) {
    const key = item.when ? format.dayKey(item.when) + "T" + Math.floor(format.minuteOfDay(item.when) / 60) : ""
    const group = groups.get(key) ??
      { heading: item.when ? format.when(hourStart(item.when, format), now) : "No date", items: [] }

    group.items.push(item)
    groups.set(key, group)
  }

  return [...groups.entries()]
}

function ScaleMenu({ scale, change }: { scale: Scale; change: (next: Scale) => void }) {
  useHotkey("Y", () => change("Year"))
  useHotkey("Q", () => change("Quarter"))
  useHotkey("M", () => change("Month"))
  useHotkey("W", () => change("Week"))

  return (
    <DropdownMenu>
      <DropdownMenuTrigger size="sm" shape="pill" aria-label={"Timeline scale, " + scale}>
        {scale}
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuRadioGroup
          value={scale}
          aria-label="Timeline scale"
          onValueChange={(value) => {
            const next = scales.find((option) => option === value)
            if (next) change(next)
          }}
        >
          {scales.map((option) => (
            <DropdownMenuRadioItem key={option} value={option} closeOnSelect>
              {option}
              <kbd className="order-last w-4 text-center font-sans text-xs text-fg-muted">{option[0]}</kbd>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Show each record on its own row with a marker at the event time. Below 640px wide, where an axis is unreadable, the
 * records become a plain list grouped by hour.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecordTimeline<Row extends DisplayRecord>({ rows, field, name: nameOf, heading, details, showApp }: {
  rows: ReadonlyArray<Row>
  field: Column<Row>
  name: (row: Row) => string
  heading: (row: Row) => ReactNode
  details: (row: Row) => ReactNode
  showApp: boolean
}) {
  const now = useNow(60000)
  const format = useFormat()
  const compact = useMediaQuery("(max-width: 639px)")
  const [scale, setScale] = useState<Scale>("Week")
  const [center, setCenter] = useState(() => Date.now())
  const [selection, select] = useState<string>()
  const scroll = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const lastRow = useRef<HTMLButtonElement | null>(null)
  const inspector = useRef<HTMLElement>(null)
  const axis = useMemo(() => calendar(center, scale, format), [center, scale, format])
  const today = axis.offset(now)
  const ticks = useMemo(() => legible(axis.ticks, today), [axis, today])
  const items: ReadonlyArray<Item<Row>> = keyedRows(rows).map(({ row, key }) => {
    const at = field.value(row)
    const when = typeof at === "number" && at > 1e11 && at < 8.64e15 ? new Date(at) : undefined

    return { key, row, when, name: nameOf(row) }
  })
  const selected = items.find((item) => item.key === selection)
  const todayKey = format.dayKey(now)
  const describe = (when: Date | undefined) => when ? format.dateTime(when) : "No date"
  const short = (when: Date | undefined) =>
    when ? format.dayKey(when) === todayKey ? format.time(when) : format.date(when) : "No date"

  function recordButton(item: Item<Row>, className: string, time: string) {
    const active = selected?.key === item.key

    return (
      <button
        type="button"
        aria-expanded={active}
        title={item.name + ", " + describe(item.when)}
        className={className}
        onClick={(event) => {
          lastRow.current = event.currentTarget
          select(active ? undefined : item.key)
          if (!active && item.when && !compact) centerOn(item.when.getTime(), true)
        }}
      >
        <span
          className={"flex h-10 items-center gap-2 rounded-lg px-2 @min-[720px]:ps-4 motion-safe:transition-colors " +
            (active ? "bg-selected" : "group-hover:bg-hover")}
        >
          {showApp && typeof item.row.app === "string"
            ? <AppMark app={item.row.app} />
            : <CalendarIcon className="shrink-0 text-icon" size={15} />}
          {/* The accessible name is one text node: a separate screen-reader-only date reads with a stray space before
              its comma, and an aria-label that differs from the visible name fails axe. */}
          <span aria-hidden={item.when ? true : undefined} className="flex-1 truncate text-[13px] font-medium">
            {item.name}
          </span>
          {item.when && <span className="sr-only">{item.name + ", " + describe(item.when)}</span>}
          {/* The name above carries the full date, so the short form stays out of it. */}
          <span
            aria-hidden="true"
            className={"shrink-0 text-[11px] tabular-nums text-fg-muted " +
              (compact ? "" : "hidden @min-[650px]:block")}
          >
            {time}
          </span>
        </span>
      </button>
    )
  }

  function centerOn(time: number, onlyIfOutside = false) {
    const container = scroll.current
    if (!container || !rail.current) return

    const offset = axis.offset(new Date(time))
    const width = container.clientWidth - rail.current.offsetWidth
    const visibleX = offset - container.scrollLeft

    if (onlyIfOutside && visibleX > 14 && visibleX < width - 14) return

    if (offset < width / 2 || offset > axis.width - width / 2) setCenter(time)
    else container.scrollLeft = offset - width / 2
  }

  const recenter = useEffectEvent(() => centerOn(center))
  useLayoutEffect(() => {
    const container = scroll.current
    if (!container) return

    recenter()
    const resize = new ResizeObserver(() => recenter())
    resize.observe(container)

    return () => resize.disconnect()
  }, [axis, compact])

  useLayoutEffect(() => {
    if (selection) inspector.current?.focus({ preventScroll: true })
  }, [selection])

  function close() {
    select(undefined)
    lastRow.current?.focus({ preventScroll: true })
  }

  return (
    <section
      aria-label="Timeline"
      className="record-timeline relative isolate min-h-72 flex-1 text-xs [--rail:clamp(180px,29cqw,310px)]"
      onKeyDown={(event) => {
        if (event.key === "Escape" && selected && !event.defaultPrevented) {
          event.stopPropagation()
          close()
        }
      }}
    >
      {compact
        ? (
          <div className="absolute inset-0 overflow-auto overscroll-contain">
            {byHour(items, format, now).map(([key, group]) => (
              <div key={key}>
                <h3 className="sticky top-0 z-10 bg-bg px-3 py-2 text-[11px] font-medium text-fg-muted">
                  {group.heading}
                </h3>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.key} className="group">
                      {recordButton(
                        item,
                        "w-full px-1.5 text-start focus-ring",
                        item.when ? format.time(item.when) : ""
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )
        : (
          <>
            <div className="absolute start-0 top-0 z-30 flex h-12 w-(--rail) items-center justify-center gap-1 bg-bg shadow-[12px_0_12px_var(--color-bg)] @min-[790px]:start-auto @min-[790px]:end-0 @min-[790px]:w-auto @min-[790px]:pe-[22px] @min-[790px]:ps-2 @min-[790px]:shadow-[-12px_0_12px_var(--color-bg)]">
              <Button size="sm" variant="secondary" shape="pill" onClick={() => centerOn(Date.now())}>Today</Button>
              <ScaleMenu
                scale={scale}
                change={(next) => {
                  setCenter(selected?.when?.getTime() ?? Date.now())
                  setScale(next)
                }}
              />
              <IconButton
                aria-label={selected ? "Hide record details" : "Show record details"}
                aria-pressed={!!selected}
                onClick={(event) => {
                  if (selected) return close()

                  lastRow.current = event.currentTarget
                  select(items[0]?.key)
                }}
              >
                <PanelLeftIcon className="rotate-180" size={15} />
              </IconButton>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute start-0 top-12 bottom-0 z-[1] w-(--rail) bg-bg border-e border-hairline"
            />
            <div
              ref={scroll}
              className="absolute inset-0 overflow-auto overscroll-contain scroll-pt-12 [scrollbar-width:thin]"
            >
              <div
                className="relative min-h-full"
                style={{ width: `calc(var(--rail) + ${axis.width}px)` }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 end-0 start-(--rail) overflow-hidden"
                >
                  {axis.ticks.map((tick) =>
                    tick.line && (
                      <div
                        key={tick.x}
                        className="absolute inset-y-0 border-s border-dashed border-hairline"
                        style={{ left: tick.x }}
                      />
                    )
                  )}
                  <div className="absolute inset-y-0 w-px bg-accent/50" style={{ left: today }} />
                </div>
                {/* The rail column is sticky in the header too, so axis labels scroll under it, not over the list. */}
                <div className="sticky top-0 z-20 grid h-12 grid-cols-[var(--rail)_minmax(0,1fr)] bg-bg">
                  <div ref={rail} className="sticky start-0 z-10 bg-bg" />
                  <div aria-hidden="true" className="relative h-full whitespace-nowrap text-[11px] tabular-nums">
                    {ticks.map(({ x, heading, label }) => (
                      <div key={x} className="absolute top-1" style={{ left: x }}>
                        {heading && (
                          <span className="absolute start-1 top-0 font-medium uppercase text-fg-muted">{heading}</span>
                        )}
                        {label && <span className="absolute top-5 -translate-x-1/2 text-fg-subtle">{label}</span>}
                      </div>
                    ))}
                    <div className="absolute inset-y-0 w-px bg-accent/50" style={{ left: today }}>
                      <span className="absolute top-6 -translate-x-1/2 rounded-full bg-accent-solid px-1.5 font-medium uppercase text-white">
                        {format.date(now)}
                      </span>
                    </div>
                  </div>
                </div>
                {items.map((item) => {
                  const active = selected?.key === item.key
                  const { key, when, name } = item

                  return (
                    <div
                      key={key}
                      className="group relative grid h-11 grid-cols-[var(--rail)_minmax(0,1fr)] items-center"
                    >
                      {recordButton(
                        item,
                        "sticky start-0 z-10 h-full border-e border-hairline bg-bg px-1.5 text-start focus-ring",
                        short(when)
                      )}
                      <div className="relative h-full overflow-hidden group-hover:bg-hover/40">
                        {when && (
                          <button
                            type="button"
                            tabIndex={-1}
                            aria-label={name + ", " + describe(when)}
                            title={describe(when)}
                            className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full"
                            style={{ left: axis.offset(when) }}
                            onClick={(event) => {
                              lastRow.current = event.currentTarget
                              select(active ? undefined : key)
                            }}
                          >
                            <span
                              className={"size-2.5 rounded-full border-2 border-bg bg-accent-solid ring-1 group-hover:ring-accent " +
                                (active ? "ring-accent" : "ring-accent/30")}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </>
        )}
      {selected && (
        <aside
          ref={inspector}
          tabIndex={-1}
          aria-label="Record details"
          className="absolute top-12 end-3 z-20 flex outline-none max-h-[calc(100%-60px)] w-[min(335px,calc(100%-24px))] flex-col gap-2 overflow-y-auto overscroll-contain rounded-xl motion-safe:animate-pop-in"
        >
          <div className="relative flex items-center gap-2 rounded-xl border border-hairline bg-panel px-4 py-3 text-[14px] font-medium shadow-sm">
            {showApp && typeof selected.row.app === "string" && <AppMark app={selected.row.app} />}
            <div
              key={selected.key}
              className="relative min-w-0 flex-1 wrap-anywhere [&_a[data-record]]:inline-flex [&_a[data-record]]:items-center [&_a[data-record]]:gap-2"
            >
              {heading(selected.row)}
            </div>
            <IconButton aria-label="Close record details" onClick={close}>
              <XIcon size={16} />
            </IconButton>
          </div>
          <div className="rounded-xl border border-hairline bg-panel p-4 shadow-sm">
            <h3 className="mb-3 font-medium text-fg-muted">Properties</h3>
            <dl className="grid gap-3">
              <div className="grid grid-cols-[35%_minmax(0,1fr)] gap-2">
                <dt className="text-fg-muted">{field.label}</dt>
                <dd>{describe(selected.when)}</dd>
              </div>
              {details(selected.row)}
            </dl>
          </div>
        </aside>
      )}
    </section>
  )
}
