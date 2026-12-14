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
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ActivityIcon,
  ArrowUpRight,
  ChevronDownIcon,
  CircleCheckIcon,
  InboxIcon,
  MinusIcon,
  PlusIcon,
  ZapIcon
} from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"

import { useWidgets, type Widget } from "../hooks/useWidgets.ts"

const zone = { timeZone: installation?.timeZone }

/** @internal */
export function Calendar() {
  const today = useNow(30000).toLocaleDateString("sv-SE", zone)
  const [value, select] = useState(today)
  const [month, browse] = useState(today.slice(0, 7))

  return (
    <div className="mx-auto flex min-h-full w-fit max-w-full flex-col items-center justify-center gap-4 p-3">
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

function Summary({ items, small }: { items: ReadonlyArray<Widget>; small: boolean }) {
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
  { show, items }: { show: (id: string) => void; items: ReadonlyArray<Widget>; preview?: boolean }
) {
  const { widgets, hidden, small, counters, move } = useWidgets(items)
  const [drag, setDrag] = useState<string>()
  const visible = widgets.filter((item) => !hidden.has(item.id))

  if (!visible.length) return null

  return (
    <section
      aria-label="Widgets"
      className="grid w-full min-w-0 gap-3 max-md:grid-cols-[repeat(auto-fit,minmax(min(134px,100%),1fr))]"
    >
      {visible.map(({ id, name, value, href }) => {
        const card = cardVariants({
          interactive: true,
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
            {href ?
              (
                <a className={card} href={href} draggable={false}>
                  <span className="flex w-full items-center gap-2 text-xs font-medium">
                    <span className="min-w-0 truncate">{name}</span>
                    <ArrowUpRight size={14} className="ml-auto shrink-0 text-icon" />
                  </span>
                  <span
                    className={"mt-1.5 break-words text-xs text-fg-muted " +
                      (small.has(id) ? "line-clamp-1" : "line-clamp-3")}
                  >
                    {value}
                  </span>
                </a>
              ) :
              (
                <button className={card} type="button" onClick={() => show(id)} aria-label={"Open " + name}>
                  {id === "calendar"
                    ? <DateCard small={small.has(id)} />
                    : <Summary items={counters} small={small.has(id)} />}
                </button>
              )}
          </div>
        )
      })}
    </section>
  )
}

/** @internal */
export function WidgetSettings({ items }: { items: ReadonlyArray<Widget> }) {
  const { widgets, hidden, small, move, toggle, resize } = useWidgets(items)

  return (
    <div className="divide-y divide-hairline">
      {widgets.map(({ id, name }, index) => (
        <div key={id} className="flex min-h-11 items-center gap-1 py-1">
          <span className="mr-auto min-w-0 truncate">{name}</span>
          <IconButton aria-label={(small.has(id) ? "Expand " : "Compact ") + name} onClick={() => resize(id)}>
            {small.has(id) ? <PlusIcon size={15} /> : <MinusIcon size={15} />}
          </IconButton>
          <IconButton
            aria-label={"Move " + name + " up"}
            disabled={index === 0}
            onClick={() => move(id, widgets[index - 1].id)}
          >
            <ChevronDownIcon size={15} className="rotate-180" />
          </IconButton>
          <IconButton
            aria-label={"Move " + name + " down"}
            disabled={index === widgets.length - 1}
            onClick={() => move(id, widgets[index + 1].id)}
          >
            <ChevronDownIcon size={15} />
          </IconButton>
          <Switch
            aria-label={"Show " + name}
            className="ml-2"
            checked={!hidden.has(id)}
            onCheckedChange={() => toggle(id)}
          />
        </div>
      ))}
    </div>
  )
}
