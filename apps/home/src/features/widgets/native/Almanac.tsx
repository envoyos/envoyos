/**
 * Local civil time and low-cost estimates for daylight and moon phase.
 * @stability unstable
 * @since 0.0.1
 */
import { QuoteIcon, SunIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"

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

function dial(now: Date) {
  const seconds = now.getSeconds()
  const minutes = now.getMinutes() + seconds / 60
  const angles = [now.getHours() * 30 + minutes / 2, minutes * 6, seconds * 6]

  return (
    <svg viewBox="-60 -60 120 120" role="img" aria-label={now.toLocaleTimeString()} className="size-full">
      <circle r={59} className="fill-current opacity-[.06]" />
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
    </svg>
  )
}

function moon(now: Date) {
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
    <div className="flex size-full items-center justify-center gap-4">
      <svg className="max-h-full w-2/5 max-w-40" aria-hidden viewBox="-55 -55 110 110">
        <circle r="50" fill="#28304b" />
        <g transform={fraction > .5 ? "scale(-1,1)" : undefined}>
          <path
            fill="#ffefc5"
            d={"M 0 -50 A50 50 0 0 1 0 50 A" + Math.abs(cosine * 50) + " 50 0 0 " + (cosine > 0 ? 0 : 1) + " 0 -50Z"}
          />
        </g>
        {[[18, 15, 10], [4, 27, 5], [-15, -24, 11], [25, -17, 6], [-30, 14, 8]].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} fill="#080a23" opacity=".1" />
        ))}
      </svg>
      <div className="min-w-0">
        <div className="text-xl font-medium tabular-nums">{Math.round(50 * (1 - cosine))}%</div>
        <div className="text-xs opacity-80">{phase}</div>
      </div>
    </div>
  )
}

function sun(now: Date, lat: number, lon: number) {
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
  const time = (minutes: number) =>
    new Date(date + 60000 * minutes).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

  return (
    <div className="flex h-full flex-col justify-center gap-1">
      <div className="flex items-center gap-2 text-xs font-medium">
        <SunIcon className="text-amber-500" size={16} />Daylight
      </div>
      <svg viewBox="0 0 240 44" className="max-h-14 w-full" aria-hidden>
        <path d="M0 39H240" stroke="currentColor" opacity=".3" />
        <path
          d="M15 39Q120 -30 225 39"
          fill="none"
          className="stroke-amber-500"
          strokeWidth="2"
          strokeDasharray="3 3"
        />
        {fraction >= 0 && fraction <= 1 && (
          <circle cx={15 + 210 * fraction} cy={39 - 138 * fraction * (1 - fraction)} r="6" className="fill-amber-400" />
        )}
        <circle cx="15" cy="39" r="3" className="fill-amber-500" />
        <circle cx="225" cy="39" r="3" className="fill-amber-500" />
      </svg>
      {Number.isFinite(delta)
        ? (
          <div className="flex justify-between text-xs tabular-nums">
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

/** @internal */
export function Almanac({ kind, settings, active, sample }: NativeProps) {
  const now = useClock(active && !sample, kind === "analog" ? 1000 : 60000)

  if (kind === "analog") return dial(now)
  if (kind === "moon") return moon(now)
  if (kind === "sun") {
    const location = coordinates(settings) ?? (sample ? { lat: 35.3, lon: 139.5 } : null)

    return location
      ? sun(now, location.lat, location.lon)
      : <span className="text-xs">Set coordinates in widget settings for daylight times.</span>
  }

  if (kind === "quote") {
    const date = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())

    return (
      <div className="flex h-full flex-col justify-center gap-1">
        <QuoteIcon className="text-violet-500" />
        <p className="font-serif text-base leading-snug">{thoughts[Math.floor(date / 86400000) % thoughts.length]}</p>
      </div>
    )
  }

  const today = now.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })
  const start = new Date(now).setHours(0, 0, 0, 0)
  const end = new Date(now).setHours(24, 0, 0, 0)
  const progress = Math.floor(100 * (now.getTime() - start) / (end - start))

  return (
    <div className="@container flex size-full flex-col justify-center gap-2">
      <div className="text-xs font-medium opacity-75">{today}</div>
      <span className="text-[clamp(18px,17cqw,76px)] leading-none font-medium tracking-tighter tabular-nums">
        {kind === "day"
          ? progress + "%"
          : now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: settings.format !== "24" })}
      </span>
      {kind === "day" && <Progress value={progress} aria-label="Day elapsed" size="sm" />}
    </div>
  )
}
