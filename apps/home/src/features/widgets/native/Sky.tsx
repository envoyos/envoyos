/**
 * Low-cost estimates for daylight and the phase of the moon.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { SunIcon } from "@envoyos/ui/icons"
import { useId } from "react"

import { column, Invite, WidgetHead } from "../components/WidgetParts.tsx"
import { coordinates } from "./location.ts"
import { type NativeProps, useClock } from "./types.ts"

const phases = [
  "New moon",
  "Waxing crescent",
  "First quarter",
  "Waxing gibbous",
  "Full moon",
  "Waning gibbous",
  "Last quarter",
  "Waning crescent"
]

const synodicMonth = 29.530588853

const craters = [
  [18, 15, 10],
  [4, 27, 5],
  [-15, -24, 11],
  [25, -17, 6],
  [-30, 14, 8],
  [-23, 4, 4],
  [-32, -10, 5],
  [22, -26, 2],
  [-1, -14, 6],
  [15, 28, 4],
  [31, 8, 3],
  [-16, 30, 7]
] as const

function Moon({ now }: { now: Date }) {
  const id = useId()
  // Mean synodic month from the January 2000 new moon.
  const cycles = (now.valueOf() - Date.UTC(2000, 0, 6, 18, 14)) / (86400000 * synodicMonth)
  const fraction = cycles - Math.floor(cycles)
  const cosine = Math.cos(2 * Math.PI * fraction)
  const phase = phases[Math.round(fraction * 8) % 8]
  const days = Math.round(((1.5 - fraction) % 1) * synodicMonth)
  const next = days === 0 ? "Full tonight" : "Full in " + days + (days === 1 ? " day" : " days")

  return (
    <div className="flex h-full min-h-fit w-full items-center gap-4 narrow:flex-col narrow:justify-center narrow:gap-1.5 narrow:text-center tall:gap-8 square:flex-col square:items-start square:justify-between square:gap-3">
      <svg
        className="w-14 shrink-0 wide:w-24 tall:w-[min(80cqmin,400px)] square:w-[min(60cqmin,340px)] square:self-center"
        aria-hidden="true"
        viewBox="-52 -52 104 104"
      >
        <defs>
          <radialGradient id={id} cx="38%" cy="32%" r="73%">
            <stop stopColor="#fffbe9" />
            <stop offset=".65" stopColor="#eddfbf" />
            <stop offset="1" stopColor="#b7a894" />
          </radialGradient>
        </defs>
        <circle r="50" fill="#3d4166" stroke="#8d92c4" strokeOpacity=".35" />
        <g transform={fraction > .5 ? "scale(-1,1)" : undefined}>
          <path
            fill={"url(#" + id + ")"}
            d={"M 0 -50 A50 50 0 0 1 0 50 A" + Math.abs(cosine * 50) + " 50 0 0 " + (cosine > 0 ? 0 : 1) + " 0 -50Z"}
          />
        </g>
        {craters.map(([x, y, r]) => <circle key={x + "/" + y} cx={x} cy={y} r={r} fill="#080a23" opacity=".1" />)}
      </svg>
      <div className="min-w-0 square:w-full">
        <div className="text-xs leading-4 font-medium wide:text-[17px] wide:leading-6 tall:text-xl tall:leading-7 wide:tracking-tight">
          {phase}
        </div>
        <div className="text-xs opacity-75 tabular-nums tall:text-[13px]">
          {Math.round(50 * (1 - cosine))}% lit<span className="narrow:hidden">. {next}</span>
        </div>
      </div>
    </div>
  )
}

// The arc of the sun over `height` units, with the sun at `share` of the day's light.
function Arc({ share, height, className }: { share: number; height: number; className: string }) {
  const id = useId()
  const top = height - 9
  const curve = "M15 " + top + "Q120 " + (12 - top) + " 225 " + top

  return (
    <svg viewBox={"0 0 240 " + height} className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#ffb636" stopOpacity=".5" />
          <stop offset="1" stopColor="#ffb636" stopOpacity=".04" />
        </linearGradient>
      </defs>
      <path d={curve + "Z"} fill={"url(#" + id + ")"} />
      <path d={"M0 " + top + "H240"} stroke="currentColor" opacity=".25" />
      <path d={curve} fill="none" className="stroke-amber-500" strokeWidth="2" strokeLinecap="round" />
      {share >= 0 && share <= 1 && (
        <circle
          cx={15 + 210 * share}
          cy={top - 4 * (top - 6) * share * (1 - share)}
          r="6"
          className="fill-amber-400 stroke-white"
          strokeWidth="2"
        />
      )}
    </svg>
  )
}

function Daylight({ now, lat, lon }: { now: Date; lat: number; lon: number }) {
  const format = useFormat()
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
  const share = ((now.getTime() - date) / 60000 - noon + delta) / (2 * delta)
  const time = (minutes: number) => format.time(date + 60000 * minutes)
  const lit = Number.isFinite(delta)

  return (
    <div className={column}>
      <WidgetHead icon={SunIcon} tone="text-amber-500" title="Daylight">
        {lit && <span className="font-normal opacity-75 narrow:hidden">{format.duration(delta * 120000)}</span>}
      </WidgetHead>
      <Arc share={share} height={44} className="min-h-0 w-full tall:hidden" />
      <Arc share={share} height={128} className="hidden min-h-0 w-full flex-1 tall:block" />
      {lit
        ? (
          <div className="flex justify-between gap-2 text-xs font-medium tabular-nums tall:text-[15px]">
            {([["Sunrise", noon - delta], ["Sunset", noon + delta]] as const).map(([name, minutes]) => (
              <span key={name} className="last:text-right">
                <span className="sr-only font-normal tall:not-sr-only tall:block tall:text-xs tall:opacity-75">
                  {name}
                  {" "}
                </span>
                {time(minutes)}
              </span>
            ))}
          </div>
        )
        : <span className="text-[13px] font-medium">{cosine < 0 ? "Midnight sun" : "Polar night"}</span>}
    </div>
  )
}

/** @internal */
export function Sky({ kind, settings, active, sample, onConfigure }: NativeProps) {
  const now = useClock(active && !sample, 60000)

  if (kind === "moon") return <Moon now={now} />

  const location = coordinates(settings) ?? (sample ? { lat: 35.3, lon: 139.5 } : null)
  if (location) return <Daylight now={now} {...location} />

  return (
    <div className={column}>
      <WidgetHead icon={SunIcon} tone="text-amber-500" title="Daylight" />
      <Invite icon={SunIcon} text="Shows when the sun rises and sets where you are.">
        <Button size="sm" variant="secondary" onClick={onConfigure}>Set location</Button>
      </Invite>
    </div>
  )
}
