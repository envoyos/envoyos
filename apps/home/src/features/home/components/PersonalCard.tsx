/**
 * The cards the owner writes: notes, links, countdowns and world clocks. A press on one opens its editor.
 * @stability unstable
 * @since 0.0.1
 */
import { useNow } from "@envoyos/react/Browser"
import { Button } from "@envoyos/ui/button"
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { useMemo } from "react"

import { Dial } from "../../widgets/components/Dial.tsx"
import { column, Figure, figure, TimeText, WidgetHead, words } from "../../widgets/components/WidgetParts.tsx"
import { noonOf, useDayFormat } from "../hooks/useDayFormat.ts"
import { templates } from "../model/templates.ts"
import type { PersonalWidget } from "../model/widgets.ts"
import { LinkList } from "./LinkList.tsx"

const minuteMs = 60000

function Countdown({ date }: { date: string }) {
  const now = useNow(minuteMs)
  const format = useFormat()
  const calendar = useDayFormat()
  const days = Math.round((Date.parse(date) - Date.parse(format.dayKey(now))) / 86400000)
  const amount = Math.abs(days)
  const unit = (amount === 1 ? "day" : "days") + (days < 0 ? " ago" : " left")
  const at = noonOf(date)

  return (
    <div className="flex w-full items-end justify-between gap-3">
      <Figure
        // A year or more away takes four digits, which the largest figure has no room for.
        className={days === 0 || amount > 999 ? words : figure + " tall:text-[clamp(28px,44cqmin,200px)]"}
        value={days === 0 ? "Today" : amount}
        unit={days !== 0 && <span className="narrow:hidden">{unit}</span>}
        detail={
          <>
            {days !== 0 && <span className="wide:hidden">{unit}</span>}
            <span className="narrow:hidden short:hidden">{calendar.date(at, { weekday: true, year: "always" })}</span>
          </>
        }
      />
      <time
        dateTime={date}
        className="hidden w-14 shrink-0 overflow-hidden rounded-xl bg-current/8 text-center wide:short:block"
      >
        <span className="block bg-violet-600 py-0.5 text-[10px] leading-4 font-semibold text-white uppercase">
          {calendar.month(at, { width: "short" })}
        </span>
        <span className="block py-1 text-xl leading-7 font-medium tracking-tight tabular-nums">{calendar.day(at)}</span>
      </time>
    </div>
  )
}

function WorldClock({ zone }: { zone: string }) {
  const now = useNow(15000)
  const format = useFormat()
  const zoned = useMemo(() => makeFormat({ ...format.settings, timeZone: zone }), [format.settings, zone])
  const minutes = zoned.minuteOfDay(now)
  const days = Math.round((Date.parse(zoned.dayKey(now)) - Date.parse(format.dayKey(now))) / 86400000)
  const ahead = days * 1440 + minutes - format.minuteOfDay(now)
  const day = days > 0 ? "Tomorrow" : days < 0 ? "Yesterday" : "Today"
  const offset = ahead === 0
    ? "same time"
    : format.duration(Math.abs(ahead) * minuteMs) + (ahead > 0 ? " ahead" : " behind")

  return (
    <div className="flex min-h-0 w-full items-end justify-between gap-3 tall:flex-1 tall:flex-col-reverse tall:items-start">
      <Figure
        className={words + " wide:short:text-[34px]"}
        value={<TimeText value={zoned.time(now)} />}
        detail={
          <>
            {day}
            <span className="narrow:hidden">, {offset}</span>
          </>
        }
      />
      <span className="hidden aspect-square w-[72px] shrink-0 wide:block tall:w-[56cqmin] tall:self-center">
        <Dial minutes={minutes} label={zoned.time(now)} />
      </span>
    </div>
  )
}

function Content({ widget }: { widget: Exclude<PersonalWidget, { kind: "links" }> }) {
  switch (widget.kind) {
    case "countdown":
      return <Countdown date={widget.date} />
    case "clock":
      return <WorldClock zone={widget.zone} />
    default:
      return (
        <span className="line-clamp-4 w-full flex-1 text-[13px] leading-5 break-words whitespace-pre-wrap tall:line-clamp-[9] tall:text-[15px] tall:leading-6">
          {widget.text}
        </span>
      )
  }
}

/** @internal */
export function PersonalCard({ widget, edit }: { widget: PersonalWidget; edit: () => void }) {
  const { icon, color } = templates[widget.kind]
  const heading = <WidgetHead icon={icon} tone={color} title={widget.name} />

  if (widget.kind === "links") {
    return (
      <div className={column}>
        <Button variant="unstyled" size="custom" className="w-full" onClick={edit} aria-label={"Edit " + widget.name}>
          {heading}
        </Button>
        <LinkList links={widget.links} />
      </div>
    )
  }

  return (
    <Button
      variant="unstyled"
      size="custom"
      className={column + " font-normal whitespace-normal"}
      onClick={edit}
      aria-label={"Edit " + widget.name}
    >
      {heading}
      <Content widget={widget} />
    </Button>
  )
}
