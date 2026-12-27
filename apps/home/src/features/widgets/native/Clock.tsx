/**
 * Local civil time: the digital and the analog clock, how much of the day has passed, and a thought for each day.
 * @stability unstable
 * @since 0.0.1
 */
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { CircleDotIcon, QuoteIcon } from "@envoyos/ui/icons"
import { useMemo } from "react"

import { Dial } from "../components/Dial.tsx"
import { column, Figure, TimeText, WidgetHead } from "../components/WidgetParts.tsx"
import { type NativeProps, useClock } from "./types.ts"

const thoughts = [
  "Leave a little room in the day for a change of plans.",
  "Choose one thing to finish before lunch.",
  "Take the long way home today.",
  "Give the next person your full attention.",
  "Step outside while the light is good.",
  "Write down one detail you want to remember.",
  "Pick up a book you never finished.",
  "Make a little time for someone you miss.",
  "Do one small favor for tomorrow morning.",
  "Notice one thing that has changed since yesterday."
]

/**
 * The digital clock's own choice, "24" or "12". Without one it follows the owner's clock.
 * @internal
 */
export const clockOf = (choice: string | undefined) => choice === "24" ? "h23" : choice === "12" ? "h12" : undefined

function Thought({ now }: { now: Date }) {
  const date = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())

  return (
    <div className={column}>
      <QuoteIcon aria-hidden="true" size={20} className="shrink-0 fill-violet-500/20 text-violet-500 tall:size-8" />
      <p className="font-serif text-[clamp(14px,8cqw,18px)] leading-snug tracking-tight text-pretty tall:text-[clamp(20px,11cqmin,40px)]">
        {thoughts[Math.floor(date / 86400000) % thoughts.length]}
      </p>
    </div>
  )
}

const halfHours = Array.from({ length: 48 }, (_, i) => i)

function DayProgress({ now }: { now: Date }) {
  const format = useFormat()
  const start = new Date(now).setHours(0, 0, 0, 0)
  const end = new Date(now).setHours(24, 0, 0, 0)
  const share = (now.getTime() - start) / (end - start)
  const progress = Math.floor(100 * share)
  const left = format.duration(Math.ceil((end - now.getTime()) / 60000) * 60000) + " left"
  const tone = (i: number) => i < share * 48 ? "bg-amber-500" : "bg-current/12"

  return (
    <div className={column}>
      <WidgetHead icon={CircleDotIcon} tone="text-amber-500" title="Today">
        <span className="font-normal opacity-75 narrow:hidden tall:hidden">{left}</span>
      </WidgetHead>
      <span aria-hidden="true" className="hidden flex-1 grid-cols-8 place-items-center gap-1 py-1 tall:grid">
        {halfHours.map((i) => <span key={i} className={"size-3 rounded-full " + tone(i)} />)}
      </span>
      <span className="tall:hidden">
        <Figure value={progress + "%"} />
      </span>
      <span className="hidden items-baseline justify-between gap-3 tall:flex">
        <span className="text-4xl leading-none font-medium tracking-tight tabular-nums">{progress}%</span>
        <span className="text-[13px] opacity-75">{left}</span>
      </span>
      <span
        role="progressbar"
        aria-label="Day elapsed"
        aria-valuenow={progress}
        className="flex h-2 shrink-0 gap-px tall:sr-only wide:gap-0.5"
      >
        {halfHours.map((i) => (
          <span key={i} className={"min-w-0 flex-1 rounded-full " + tone(i) + (i % 2 ? " narrow:hidden" : "")} />
        ))}
      </span>
    </div>
  )
}

function Digital({ now, hourCycle }: { now: Date; hourCycle: ReturnType<typeof clockOf> }) {
  const format = useFormat()
  const cycle = hourCycle ?? format.settings.hourCycle
  const clock = useMemo(() => makeFormat({ ...format.settings, hourCycle: cycle }), [format.settings, cycle])

  const value = clock.time(now)
  // A square tile sets the minutes under the hours, so both can be twice the size.
  const [, hours = value, minutes = ""] = /^(.*?\d+)(\D\d.*)$/.exec(value) ?? []

  return (
    <div className={column}>
      <span className="text-xs leading-5 font-medium opacity-85 tall:text-[15px]">
        <span className="narrow:hidden">{format.date(now, { weekday: true, width: "long" })}</span>
        <span className="wide:hidden">{format.date(now, { weekday: true })}</span>
      </span>
      <time
        dateTime={now.toISOString()}
        className="text-[clamp(28px,27cqw,150px)] leading-[.85] font-medium tracking-[-.055em] whitespace-nowrap tabular-nums square:text-[min(46cqw,42cqh)]"
      >
        <TimeText value={hours} />
        <span className="square:block">
          <span className="square:hidden">{minutes.slice(0, 1)}</span>
          <TimeText value={minutes.slice(1)} />
        </span>
      </time>
    </div>
  )
}

function Analog({ now }: { now: Date }) {
  const format = useFormat()

  return (
    <div className="flex size-full items-center justify-center gap-5">
      <span className="aspect-square h-full max-w-full min-w-0">
        <Dial minutes={format.minuteOfDay(now)} seconds={now.getSeconds()} label={format.time(now)} />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5 narrow:hidden square:hidden">
        <span className="text-xs font-medium text-orange-500">{format.weekday(now, "long")}</span>
        <span className="text-[clamp(34px,24cqh,72px)] leading-none font-medium tracking-tight tabular-nums">
          {format.day(now)}
        </span>
        <span className="text-xs opacity-75">{format.month(now)}</span>
      </span>
    </div>
  )
}

/** @internal */
export function Clock({ kind, settings, active, sample }: NativeProps) {
  const now = useClock(active && !sample, kind === "analog" ? 1000 : 60000)

  if (kind === "analog") return <Analog now={now} />
  if (kind === "quote") return <Thought now={now} />
  if (kind === "day") return <DayProgress now={now} />

  return <Digital now={now} hourCycle={clockOf(settings.format)} />
}
