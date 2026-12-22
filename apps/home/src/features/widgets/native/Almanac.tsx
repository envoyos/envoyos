/**
 * Local civil time and low-cost estimates for daylight and moon phase.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { type Format, makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { QuoteIcon, SunIcon } from "@envoyos/ui/icons"
import { useId, useMemo } from "react"

import { coordinates } from "./Feed.tsx"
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

function dial(now: Date, format: Format) {
  const seconds = now.getSeconds()
  const minutes = now.getMinutes() + seconds / 60
  const angles = [now.getHours() * 30 + minutes / 2, minutes * 6, seconds * 6]

  return (
    <svg viewBox="-60 -60 120 120" role="img" aria-label={format.time(now)} className="size-full">
      <circle r={59} className="fill-panel/70 stroke-current/10" />
      <circle r={57} className="fill-none stroke-current/10" strokeWidth=".5" />
      {Array.from({ length: 60 }, (_, i) => (
        <path
          key={i}
          d={i % 5 ? "M0 -55v3" : "M0 -55v8"}
          transform={"rotate(" + i * 6 + ")"}
          stroke="currentColor"
          strokeWidth={i % 5 ? 1 : 2}
          opacity={i % 5 ? .35 : 1}
        />
      ))}
      {[12, 3, 6, 9].map((n, i) => (
        <text
          key={n}
          x={[0, 37, 0, -37][i]}
          y={[-33, 4, 41, 4][i]}
          textAnchor="middle"
          fill="currentColor"
          fontSize={12}
        >
          {n}
        </text>
      ))}
      {angles.map((a, i) => (
        <path
          key={i}
          transform={"rotate(" + a + ")"}
          d={["M0 4V-26", "M0 6V-40", "M0 10V-51"][i]}
          strokeWidth={[5, 3, 1.5][i]}
          strokeLinecap="round"
          className={i === 2 ? "stroke-orange-500" : "stroke-current"}
        />
      ))}
      <circle r={3} className="fill-orange-500" />
      <circle r={1.2} className="fill-panel" />
    </svg>
  )
}

function moon(now: Date, id: string) {
  // Mean synodic month from the January 2000 new moon.
  const cycles = (now.valueOf() - Date.UTC(2000, 0, 6, 18, 14)) / (86400000 * 29.530588853)
  const fraction = cycles - Math.floor(cycles)
  const cosine = Math.cos(2 * Math.PI * fraction)
  const phase = [
    "New moon",
    "Waxing crescent",
    "First quarter",
    "Waxing gibbous",
    "Full moon",
    "Waning gibbous",
    "Last quarter",
    "Waning crescent"
  ][Math.round(fraction * 8) % 8]

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-0.5 text-center @min-[180px]:flex-row @min-[180px]:gap-5 @min-[180px]:text-left">
      <svg
        className="w-12 drop-shadow-md @min-[180px]:w-[34%] @min-[180px]:max-w-32"
        aria-hidden
        viewBox="-55 -55 110 110"
      >
        <defs>
          <radialGradient id={id} cx="38%" cy="32%" r="73%">
            <stop stopColor="#fffbe9" />
            <stop offset=".65" stopColor="#eddfbf" />
            <stop offset="1" stopColor="#b7a894" />
          </radialGradient>
        </defs>
        <circle r="50" fill="#252741" />
        <g transform={fraction > .5 ? "scale(-1,1)" : undefined}>
          <path
            fill={"url(#" + id + ")"}
            d={"M 0 -50 A50 50 0 0 1 0 50 A" + Math.abs(cosine * 50) + " 50 0 0 " + (cosine > 0 ? 0 : 1) + " 0 -50Z"}
          />
        </g>
        {[
          [18, 15, 10],
          [4, 27, 5],
          [-15, -24, 11],
          [25, -17, 6],
          [-30, 14, 8],
          [-23, 4, 4],
          [-32, -10, 5],
          [22, -26, 2],
          [-1, -14, 6],
          [0, -4, 2],
          [15, 28, 4],
          [31, 8, 3],
          [-16, 30, 7]
        ].map(([x, y, r]) => <circle key={x + "/" + y} cx={x} cy={y} r={r} fill="#080a23" opacity=".1" />)}
      </svg>
      <div className="min-w-0">
        <div className="text-lg font-medium leading-tight tracking-tight tabular-nums @min-[180px]:text-3xl">
          {Math.round(50 * (1 - cosine))}%
        </div>
        <div className="text-xs opacity-80">{phase}</div>
      </div>
    </div>
  )
}

function sun(now: Date, lat: number, lon: number, id: string, format: Format) {
  const date = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const ordinal = (date - Date.UTC(now.getFullYear(), 0, 1)) / 86400000 + 1
  const rad = Math.PI / 180
  const angle = rad * 360 * (ordinal - 81) / 365
  const shift = 9.87 * Math.sin(2 * angle) - 7.53 * Math.cos(angle) - 1.5 * Math.sin(angle)
  const declination = rad * 23.44 * Math.sin(angle)
  const noon = 720 - 4 * lon - shift
  const cosine = (Math.sin(-.833 * rad) - Math.sin(lat * rad) * Math.sin(declination)) /
    (Math.cos(lat * rad) * Math.cos(declination))
  const delta = Math.acos(cosine) * 4 / rad
  const fraction = ((now.getTime() - date) / 60000 - noon + delta) / (2 * delta)
  const time = (minutes: number) => format.time(date + 60000 * minutes)

  return (
    <div className="flex min-h-full flex-col justify-center gap-1">
      <div className="flex items-center gap-2 text-xs font-medium">
        <SunIcon className="text-amber-500" size={16} />Daylight
      </div>
      <svg viewBox="0 -4 240 48" className="max-h-14 w-full" aria-hidden>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#ffb636" stopOpacity=".5" />
            <stop offset="1" stopColor="#ffb636" stopOpacity=".04" />
          </linearGradient>
        </defs>
        <path d="M15 39Q120 -30 225 39Z" fill={"url(#" + id + ")"} />
        <path d="M0 39H240" stroke="currentColor" opacity=".3" />
        <path
          d="M15 39Q120 -30 225 39"
          fill="none"
          className="stroke-amber-500"
          strokeWidth="2"
          strokeDasharray="3 3"
        />
        {fraction >= 0 && fraction <= 1 && (
          <circle
            cx={15 + 210 * fraction}
            cy={39 - 138 * fraction * (1 - fraction)}
            r="6"
            className="fill-amber-400 stroke-white"
            strokeWidth="2"
          />
        )}
        <circle cx="15" cy="39" r="3" className="fill-amber-500" />
        <circle cx="225" cy="39" r="3" className="fill-amber-500" />
      </svg>
      {Number.isFinite(delta)
        ? (
          <div className="flex flex-wrap justify-between gap-1 text-xs tabular-nums">
            <span>
              <span className="sr-only">Sunrise </span>
              {time(noon - delta)}
            </span>
            <span>
              <span className="sr-only">Sunset </span>
              {time(noon + delta)}
            </span>
          </div>
        )
        : <span>{cosine < 0 ? "Midnight sun" : "Polar night"}</span>}
    </div>
  )
}

/**
 * The digital clock's own choice, "24" or "12". Without one it follows the owner's clock.
 * @internal
 */
export const clockOf = (choice: string | undefined) => choice === "24" ? "h23" : choice === "12" ? "h12" : undefined

/** @internal */
export function Almanac({ kind, settings, active, sample, onConfigure }: NativeProps) {
  const id = useId()
  const now = useClock(active && !sample, kind === "analog" ? 1000 : 60000)
  const format = useFormat()
  const hourCycle = clockOf(settings.format) ?? format.settings.hourCycle
  const clock = useMemo(() => makeFormat({ ...format.settings, hourCycle }), [format.settings, hourCycle])

  if (kind === "analog") return dial(now, format)
  if (kind === "moon") return moon(now, id)
  if (kind === "sun") {
    const location = coordinates(settings) ?? (sample ? { lat: 35.3, lon: 139.5 } : null)

    return location
      ? sun(now, location.lat, location.lon, id, format)
      : (
        <div className="flex min-h-full flex-col items-center justify-center gap-2 text-center text-xs">
          <SunIcon className="text-amber-500" size={22} />
          Sunrise and sunset
          <Button size="sm" variant="secondary" onClick={onConfigure}>Set location</Button>
        </div>
      )
  }

  if (kind === "quote") {
    const date = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())

    return (
      <div className="flex min-h-full flex-col justify-center gap-1">
        <QuoteIcon size={22} className="fill-violet-500/20 text-violet-500" />
        <p className="font-serif text-[clamp(14px,7cqw,30px)] leading-snug text-pretty tracking-tight">
          {thoughts[Math.floor(date / 86400000) % thoughts.length]}
        </p>
      </div>
    )
  }

  const today = format.date(now, { weekday: true, width: "long" })
  const start = new Date(now).setHours(0, 0, 0, 0)
  const end = new Date(now).setHours(24, 0, 0, 0)
  const progress = Math.floor(100 * (now.getTime() - start) / (end - start))

  if (kind === "day") {
    const minutes = Math.ceil((end - now.getTime()) / 60000)
    return (
      <div className="flex min-h-full flex-col justify-center gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-[clamp(26px,15cqw,60px)] font-medium leading-none tracking-tighter tabular-nums">
            {progress}%
          </span>
          <span className="text-xs opacity-80">{Math.floor(minutes / 60)}h {minutes % 60}m left</span>
        </div>
        <div
          role="progressbar"
          aria-label="Day elapsed"
          aria-valuenow={progress}
          className="flex h-6 items-end gap-px @min-[180px]:gap-[2px]"
        >
          {Array.from({ length: 48 }, (_, i) => (
            <span
              key={i}
              className={"min-w-0 flex-1 rounded-full " + (i % 6 ? "h-3 " : "h-5 ") +
                (i * 100 < progress * 48 ? "bg-accent-solid" : "bg-current/15")}
            />
          ))}
        </div>
        <span className="hidden justify-between text-[10px] tabular-nums opacity-75 @min-[180px]:flex">
          {["00", "06", "12", "18", "24"].map((hour) => <span key={hour}>{hour}</span>)}
        </span>
      </div>
    )
  }

  // The day period ("PM", "午後") is the only run of letters in a formatted time.
  const parts = clock.time(now).split(/(\p{L}[\p{L}.]*)/u)

  return (
    <div className="flex min-h-full flex-col justify-center gap-1">
      <div className="text-xs font-medium opacity-80">{today}</div>
      <time className="text-[clamp(22px,21cqw,78px)] leading-none font-medium tracking-[-.055em] tabular-nums">
        {parts.map((value, index) =>
          index % 2 ? <span key={index} className="text-[.36em] tracking-tight opacity-80">{value}</span> : value
        )}
      </time>
    </div>
  )
}
