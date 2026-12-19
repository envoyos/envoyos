/**
 * The desktop's calendar, personal activity and installed app widgets.
 * @stability unstable
 * @since 0.0.1
 */
import { installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { Calendar as Month } from "@envoyos/ui/calendar"
import { cardVariants } from "@envoyos/ui/card"
import { ActivityIcon, ArrowUpRight, CircleCheckIcon, InboxIcon, ZapIcon } from "@envoyos/ui/icons"
import { Sparkline } from "@envoyos/ui/sparkline"
import { useState } from "react"

import { useWidgets } from "../hooks/useWidgets.ts"
import type { Contribution, Counter, PersonalWidget, Widget } from "../model/widgets.ts"
import { templates, WidgetEditor } from "./WidgetEditor.tsx"

const zone = { timeZone: installation?.timeZone }

/** @internal */
export function Calendar() {
  const now = useNow(15000)
  const today = now.toLocaleDateString("sv-SE", zone)
  const [value, select] = useState(today)
  const [month, browse] = useState(today.slice(0, 7))

  return (
    <div className="mx-auto flex w-full flex-col items-center gap-3 p-4">
      <time dateTime={now.toISOString()} className="flex w-full flex-col gap-1 px-1 text-[13px] text-fg-muted">
        {now.toLocaleDateString(installation?.locale, { ...zone, weekday: "long", month: "long", day: "numeric" })}
        <span className="text-2xl font-medium tracking-tight text-ink tabular-nums">
          {now.toLocaleTimeString(installation?.locale, { ...zone, hour: "numeric", minute: "2-digit" })}
        </span>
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
        {...installation ? { locale: installation.locale, timeZone: installation.timeZone } : {}}
      />
      <div className="flex w-full items-center justify-between gap-3 border-t border-hairline pt-3 text-xs text-fg-muted">
        <time dateTime={value}>
          {new Date(value + "T12:00:00Z").toLocaleDateString(installation?.locale, {
            dateStyle: "medium",
            timeZone: "UTC"
          })}
        </time>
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
  const locale = installation?.locale ?? navigator.language
  const [year, month, day] = now.toLocaleDateString("sv-SE", zone).split("-").map(Number)
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const formatWeekday = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" })

  return (
    <>
      <span className="flex w-full items-center gap-2.5">
        <span className="text-[28px] leading-none font-medium tracking-tight tabular-nums">{day}</span>
        <span className="min-w-0 text-xs">
          <span className="block truncate font-semibold text-accent">
            {now.toLocaleDateString(locale, { ...zone, weekday: "long" })}
          </span>
          <span className="block truncate text-fg-muted">
            {now.toLocaleDateString(locale, { ...zone, month: "long", year: "numeric" })}
          </span>
        </span>
      </span>
      {!small && (
        <span
          className="mt-3 hidden w-full grid-cols-7 justify-items-center gap-y-0.5 text-[11px] tabular-nums md:grid"
          aria-hidden="true"
        >
          {Array.from({ length: 7 }, (_, index) => (
            <span key={index} className="mb-1 text-[10px] font-medium text-fg-subtle">
              {formatWeekday.format(Date.UTC(2024, 0, 7 + index))}
            </span>
          ))}
          {Array.from({ length: count }, (_, index) => (
            <span
              key={index}
              style={index === 0 ? { gridColumnStart: first + 1 } : undefined}
              aria-current={day === index + 1 ? "date" : undefined}
              className="grid size-5 place-items-center rounded-full aria-[current=date]:bg-accent-solid aria-[current=date]:font-medium aria-[current=date]:text-white"
            >
              {index + 1}
            </span>
          ))}
        </span>
      )}
    </>
  )
}

function Summary({ items, small }: { items: ReadonlyArray<Counter>; small: boolean }) {
  return (
    <span className="grid w-full gap-2 text-xs">
      {!small && <span className="hidden font-medium md:block">Activity</span>}
      {items.map(({ id, name, value }, index) => {
        const Icon = [InboxIcon, CircleCheckIcon, ZapIcon][index] ?? ActivityIcon

        return (
          <span key={id} className="flex items-center gap-2">
            <Icon size={14} className="shrink-0 text-icon" />
            <span className="min-w-0 truncate text-fg-muted">{name}</span>
            <span className="ml-auto font-medium tabular-nums">{value}</span>
          </span>
        )
      })}
    </span>
  )
}

/** @internal */
export function Widgets(
  { show, items }: { show: (id: string) => void; items: ReadonlyArray<Widget> }
) {
  const { widgets, hidden, small, move, save, remove } = useWidgets(items)
  const [draft, edit] = useState<PersonalWidget>()
  const [drag, setDrag] = useState<string>()
  const visible = widgets.filter((item) => !hidden.has(item.id))

  if (!visible.length) return null

  return (
    <section
      aria-label="Widgets"
      className="grid w-full min-w-0 gap-3 max-md:grid-cols-[repeat(auto-fit,minmax(min(134px,100%),1fr))]"
    >
      {visible.map((item) => {
        const { id, name } = item
        const compact = small.has(id)
        const links = item.source !== "system" && (item.widget.kind === "links" || item.widget.kind === "shortcuts")
        const card = cardVariants({
          interactive: !links,
          className: "h-full w-full justify-center overflow-hidden p-3 text-left text-[13px] md:p-4"
        })

        return (
          <div
            key={id}
            draggable
            className={"min-w-0 " + (drag === id ? "opacity-50" : "")}
            onDragStart={(event) => {
              event.stopPropagation()
              event.dataTransfer.effectAllowed = "move"
              event.dataTransfer.setData("application/x-home-widget", id)
              setDrag(id)
            }}
            onDragOver={(event) => {
              if (drag) event.preventDefault()
            }}
            onDrop={(event) => {
              if (!drag) return
              event.preventDefault()
              event.stopPropagation()
              move(drag, id)
              setDrag(undefined)
            }}
            onDragEnd={() => setDrag(undefined)}
          >
            {item.source === "system" ?
              (
                <Button
                  variant="unstyled"
                  size="custom"
                  className={card}
                  type="button"
                  onClick={() => show(id)}
                  aria-label={"Open " + name}
                >
                  {item.counters ? <Summary items={item.counters} small={compact} /> : <DateCard small={compact} />}
                </Button>
              ) :
              item.source === "app" ?
              <AppCard item={item} small={compact} card={card} /> :
              <PersonalCard widget={item.widget} small={compact} card={card} edit={() => edit(item.widget)} />}
          </div>
        )
      })}
      {draft && <WidgetEditor draft={draft} save={save} remove={remove} close={() => edit(undefined)} />}
    </section>
  )
}

interface CardProps {
  small: boolean
  card: string
}

function AppCard({ item, small, card }: CardProps & { item: Extract<Widget, { source: "app" }> }) {
  const { name, widget, origin } = item
  const heading = (
    <span className="flex w-full items-center gap-2 text-xs font-medium">
      <span className="min-w-0 truncate" title={name}>{name}</span>
      <ArrowUpRight size={14} className="ml-auto shrink-0 text-icon" />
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

function AppContent({ widget, small }: { widget: Exclude<Contribution, { kind: "shortcuts" }>; small: boolean }) {
  switch (widget.kind) {
    case "metric":
    case "trend":
      return (
        <span className="mt-2 grid w-full gap-1">
          <span className="truncate text-xl font-medium tracking-tight tabular-nums" title={widget.value}>
            {widget.value}
          </span>
          {!small && widget.caption && (
            <span className="truncate text-xs text-fg-muted" title={widget.caption}>{widget.caption}</span>
          )}
          {!small && widget.kind === "trend" && <Sparkline points={widget.points} className="mt-1" />}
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
          className="flex min-w-0 items-center gap-2 rounded py-1 text-fg-muted hover:text-accent"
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
  const locale = installation?.locale ?? navigator.language
  const date = widget.kind === "clock" ? now : new Date(widget.date)
  const days = Math.round((date.getTime() - Date.parse(now.toLocaleDateString("sv-SE", zone))) / 86400000)
  const value = widget.kind === "clock"
    ? now.toLocaleTimeString(locale, { timeZone: widget.zone, hour: "numeric", minute: "2-digit" })
    : days === 0
    ? "Today"
    : Math.abs(days) + (Math.abs(days) === 1 ? " day" : " days") + (days < 0 ? " ago" : " left")

  return (
    <>
      <span className="mt-2 text-[22px] leading-7 font-medium tracking-tight tabular-nums">{value}</span>
      {!small && (
        <span className="mt-1 text-xs text-fg-muted">
          {date.toLocaleDateString(locale, {
            timeZone: widget.kind === "clock" ? widget.zone : "UTC",
            weekday: "short",
            day: "numeric",
            month: "short",
            ...widget.kind === "countdown" ? { year: "numeric" } : {}
          })}
        </span>
      )}
    </>
  )
}
