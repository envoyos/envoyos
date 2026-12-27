/**
 * The desktop's calendar, personal activity and installed app widgets.
 * @stability unstable
 * @since 0.0.1
 */
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { Calendar as Month } from "@envoyos/ui/calendar"
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, CircleCheckIcon, InboxIcon, ZapIcon } from "@envoyos/ui/icons"
import { Sparkline } from "@envoyos/ui/sparkline"
import { useMemo, useState } from "react"

import { templates } from "../model/templates.ts"
import type { Contribution, Counter, PersonalWidget, Widget } from "../model/widgets.ts"

// Calendar days such as "2026-12-19" name no zone. Formatting their UTC noon in UTC shows the same day everywhere.
function useDayFormat() {
  const { settings } = useFormat()

  return useMemo(() => makeFormat({ ...settings, timeZone: "UTC" }), [settings])
}

const noonOf = (key: string) => Date.parse(key + "T12:00:00Z")

/** @internal */
export function Calendar() {
  const now = useNow(15000)
  const format = useFormat()
  const days = useDayFormat()
  const today = format.dayKey(now)
  const [value, select] = useState(today)
  const [month, browse] = useState(today.slice(0, 7))

  return (
    <div className="mx-auto flex w-full flex-col items-center gap-3 p-4">
      <time dateTime={now.toISOString()} className="flex w-full flex-col gap-1 px-1 text-[13px] text-fg-muted">
        {format.date(now, { weekday: true, width: "long" })}
        <span className="text-2xl font-medium tracking-tight text-ink tabular-nums">{format.time(now)}</span>
      </time>
      <Month
        bare
        fixedWeeks
        aria-label="Calendar"
        month={month}
        onMonthChange={browse}
        today={today}
        value={value}
        onValueChange={(next) => {
          if (typeof next === "string") select(next)
        }}
        {...format.settings.locale ? { locale: format.settings.locale } : {}}
        {...format.settings.timeZone ? { timeZone: format.settings.timeZone } : {}}
      />
      <div className="flex w-full items-center justify-between gap-3 border-t border-hairline pt-3 text-xs text-fg-muted">
        <time dateTime={value}>{days.date(noonOf(value), { year: "always" })}</time>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            browse(today.slice(0, 7))
            select(today)
          }}
        >
          Today
        </Button>
      </div>
    </div>
  )
}

function DateCard({ small }: { small: boolean }) {
  const now = useNow(30000)
  const format = useFormat()
  const days = useDayFormat()
  const [year, month, day] = format.dayKey(now).split("-").map(Number)
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate()

  return (
    <>
      <span className="flex w-full flex-wrap items-center gap-2.5">
        <span className="text-[clamp(28px,15cqw,52px)] leading-none font-medium tracking-tight tabular-nums">
          {day}
        </span>
        <span className="min-w-0 text-xs">
          <span className="block truncate font-semibold text-accent-700">
            {format.weekday(now, "long")}
          </span>
          <span className="block truncate text-fg-muted">
            {format.month(now, { year: true })}
          </span>
        </span>
      </span>
      {!small && (
        <span
          className="mt-3 grid w-full flex-1 grid-cols-7 place-items-center gap-y-1 border-t border-current/10 pt-3 text-xs tabular-nums"
          aria-hidden="true"
        >
          {Array.from({ length: 7 }, (_, index) => (
            <span key={index} className="mb-1 text-[10px] font-medium text-fg-subtle">
              {days.weekday(Date.UTC(2024, 0, 7 + index), "narrow")}
            </span>
          ))}
          {Array.from({ length: count }, (_, index) => (
            <span
              key={index}
              style={index === 0 ? { gridColumnStart: first + 1 } : undefined}
              aria-current={day === index + 1 ? "date" : undefined}
              className="grid size-[clamp(18px,8cqw,28px)] place-items-center rounded-full aria-[current=date]:bg-accent-solid aria-[current=date]:font-medium aria-[current=date]:text-white"
            >
              {index + 1}
            </span>
          ))}
        </span>
      )}
    </>
  )
}

// Where each count leads: unread messages open the bell, the rest open the page that lists them.
const summaryRows = {
  inbox: { icon: InboxIcon, tone: "text-sky-500", place: "notifications" },
  approvals: { icon: CircleCheckIcon, tone: "text-emerald-500", place: "approvals" },
  runs: { icon: ZapIcon, tone: "text-orange-500", place: "activity" }
}

function Summary({ items, small, show }: {
  items: ReadonlyArray<Counter>
  small: boolean
  show: (id: string) => void
}) {
  return (
    <div className={"flex h-full flex-col text-[13px] " + (small ? "justify-between" : "gap-1")}>
      {!small && <span className="mb-1 px-1.5 font-medium">Summary</span>}
      {items.map(({ id, name, value }) => {
        const { icon: Icon, tone, place } = summaryRows[id]

        return (
          <Button
            key={id}
            variant="unstyled"
            size="custom"
            className="-mx-1 flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors hover:bg-current/5 active:bg-current/10"
            onClick={() => show(place)}
          >
            <Icon size={16} className={"shrink-0 " + tone} />
            <span className="min-w-0 truncate text-fg-muted">{name}</span>
            {value ?
              <span className="ml-auto font-semibold tabular-nums">{value}</span> :
              <span aria-hidden="true" className="ml-auto h-3.5 w-5 animate-pulse rounded bg-current/10" />}
          </Button>
        )
      })}
    </div>
  )
}

/** @internal */
export function ClassicCard(
  { item, small, show, edit }: { item: Widget; small: boolean; show: (id: string) => void; edit: () => void }
) {
  const card =
    "group/card flex min-h-full w-full flex-col items-start justify-center rounded-xl text-left text-[13px] whitespace-normal transition-colors hover:bg-current/5 active:bg-current/10"
  if (item.source === "app") return <AppCard item={item} small={small} card={card} />
  if (item.source === "personal") return <PersonalCard widget={item.widget} small={small} card={card} edit={edit} />
  if (item.counters) return <Summary items={item.counters} small={small} show={show} />

  return (
    <Button
      variant="unstyled"
      size="custom"
      className={card + (small ? "" : " h-full")}
      onClick={() => show(item.id)}
    >
      <span className="sr-only">{"Open " + item.name + ","}</span>
      <DateCard small={small} />
    </Button>
  )
}

interface CardProps {
  small: boolean
  card: string
}

function AppCard({ item, small, card }: CardProps & { item: Extract<Widget, { source: "app" }> }) {
  const { name, widget, origin } = item
  if (widget.kind === "live") return null

  const heading = (
    <span className="flex w-full items-center gap-2 text-xs font-medium">
      <span className="min-w-0 truncate" title={name}>{name}</span>
      <ArrowUpRight
        size={14}
        className="ml-auto shrink-0 text-icon transition-transform motion-safe:group-hover/card:translate-x-0.5 motion-safe:group-hover/card:-translate-y-0.5"
      />
    </span>
  )
  const href = new URL(widget.path, origin).href

  if (widget.kind === "shortcuts") {
    return (
      <div className={card}>
        <a href={href} className="w-full hover:text-accent" draggable={false}>{heading}</a>
        <Links
          links={widget.links.map((link) => ({ name: link.name, href: new URL(link.path, origin).href }))}
          small={small}
        />
      </div>
    )
  }

  return (
    <a className={card} href={href} draggable={false}>
      {heading}
      <AppContent widget={widget} small={small} />
    </a>
  )
}

function AppContent(
  { widget, small }: { widget: Exclude<Contribution, { kind: "shortcuts" | "live" }>; small: boolean }
) {
  switch (widget.kind) {
    case "metric":
    case "trend":
      return (
        <span className="mt-2 grid w-full gap-1">
          <span
            className="truncate text-[clamp(18px,11cqw,46px)] font-medium tracking-tight tabular-nums"
            title={widget.value}
          >
            {widget.value}
          </span>
          {!small && widget.caption && (
            <span className="truncate text-xs text-fg-muted" title={widget.caption}>{widget.caption}</span>
          )}
          {!small && widget.kind === "trend" && <Sparkline values={widget.points} className="mt-1" />}
        </span>
      )
    case "list":
      return (
        <span className="mt-2 grid w-full gap-1.5 text-xs">
          {widget.rows.slice(0, small ? 2 : undefined).map(({ label, value }, index) => (
            <span key={index} className="flex min-w-0 justify-between gap-2" title={label + " " + value}>
              <span className="truncate text-fg-muted">{label}</span>
              <span className="truncate font-medium tabular-nums">{value}</span>
            </span>
          ))}
        </span>
      )
    default:
      return (
        <span className={"mt-1.5 break-words text-xs text-fg-muted " + (small ? "line-clamp-1" : "line-clamp-3")}>
          {widget.text}
        </span>
      )
  }
}

function Links({ links, small }: { links: ReadonlyArray<{ name: string; href: string }>; small: boolean }) {
  return (
    <div className={"mt-2 grid w-full text-xs " + (small ? "" : "gap-1.5")}>
      {links.map(({ name, href }, index) => (
        <a
          key={index}
          href={href}
          draggable={false}
          className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-fg-muted transition-colors hover:bg-current/5 hover:text-accent active:bg-current/10"
        >
          <span className="truncate" title={name}>{name}</span>
          <ArrowUpRight size={12} className="ml-auto shrink-0" />
        </a>
      ))}
    </div>
  )
}

function PersonalCard({ widget, small, card, edit }: CardProps & { widget: PersonalWidget; edit: () => void }) {
  const template = templates[widget.kind]
  const heading = (
    <span className="flex w-full items-center gap-2 text-xs font-medium">
      <template.icon size={15} className={template.color + " shrink-0"} />
      <span className="truncate" title={widget.name}>{widget.name}</span>
    </span>
  )

  if (widget.kind === "links") {
    return (
      <div className={card}>
        <Button
          variant="unstyled"
          size="custom"
          type="button"
          onClick={edit}
          className="w-full hover:text-accent"
          aria-label={"Edit " + widget.name}
        >
          {heading}
        </Button>
        <Links links={widget.links} small={small} />
      </div>
    )
  }

  return (
    <Button
      variant="unstyled"
      size="custom"
      className={card}
      type="button"
      onClick={edit}
      aria-label={"Edit " + widget.name}
    >
      {heading}
      {widget.kind === "note" ?
        (
          <span
            className={"mt-2 w-full text-[13px] leading-5 whitespace-pre-wrap break-words " +
              (small ? "line-clamp-2" : "line-clamp-6")}
          >
            {widget.text}
          </span>
        ) :
        <TimeValue widget={widget} small={small} />}
    </Button>
  )
}

function TimeValue(
  { widget, small }: { widget: Extract<PersonalWidget, { kind: "clock" | "countdown" }>; small: boolean }
) {
  const now = useNow(15000)
  const format = useFormat()
  const calendarDays = useDayFormat()
  const zone = widget.kind === "clock" ? widget.zone : undefined
  const zoned = useMemo(() => zone ? makeFormat({ ...format.settings, timeZone: zone }) : format, [format, zone])
  const days = widget.kind === "countdown"
    ? Math.round((Date.parse(widget.date) - Date.parse(format.dayKey(now))) / 86400000)
    : 0
  const value = widget.kind === "clock"
    ? zoned.time(now)
    : days === 0
    ? "Today"
    : Math.abs(days) + (Math.abs(days) === 1 ? " day" : " days") + (days < 0 ? " ago" : " left")

  return (
    <>
      <span className="mt-2 text-[clamp(18px,10cqw,46px)] leading-tight font-medium tracking-tight tabular-nums">
        {value}
      </span>
      {!small && (
        <span className="mt-1 text-xs text-fg-muted">
          {widget.kind === "clock"
            ? zoned.date(now, { weekday: true })
            : calendarDays.date(noonOf(widget.date), { weekday: true, year: "always" })}
        </span>
      )}
    </>
  )
}
