/**
 * The weather where the owner says they are, from Open-Meteo.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { CloudIcon } from "@envoyos/ui/icons"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { column, figure, Invite, WidgetHead } from "../components/WidgetParts.tsx"
import { endpoint, feeds, type Forecast } from "./feeds.ts"
import type { NativeProps } from "./types.ts"
import { conditionOf, WeatherIcon } from "./WeatherIcon.tsx"

const example: Forecast = {
  current: { temperature_2m: 23, wind_speed_10m: 9, weather_code: 2, is_day: 1 },
  daily: {
    time: ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-04", "2026-06-05", "2026-06-06"],
    weather_code: [2, 0, 3, 61, 80, 1],
    temperature_2m_max: [25, 27, 22, 19, 21, 24],
    temperature_2m_min: [16, 17, 15, 13, 14, 15]
  }
}

const degrees = (value: number) => Math.round(value) + "°"

function Report({ forecast: { current, daily } }: { forecast: Forecast }) {
  const format = useFormat()
  const { name } = conditionOf(current.weather_code)

  return (
    <div className={column}>
      <div className="flex items-start justify-between gap-3 narrow:flex-row-reverse narrow:justify-end">
        <span className={figure}>{degrees(current.temperature_2m)}</span>
        <WeatherIcon
          code={current.weather_code}
          night={!current.is_day}
          className="-mt-1 size-8 shrink-0 wide:size-14 tall:size-[34cqmin]"
        />
      </div>
      <div className="text-xs">
        <p className="truncate text-[13px] font-medium tall:text-base">{name}</p>
        <p className="flex justify-between gap-2 opacity-75">
          <span className="narrow:hidden">Wind {Math.round(current.wind_speed_10m)} km/h</span>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" draggable={false}>Open-Meteo</a>
        </p>
      </div>
      <div className="hidden justify-between border-t border-current/10 pt-2.5 text-xs tall:wide:flex">
        {daily.time.slice(1, 6).map((date, i) => (
          <span key={date} className="grid justify-items-center gap-1 tabular-nums">
            <span className="opacity-75">{format.weekday(new Date(date + "T12:00"), "short")}</span>
            <WeatherIcon code={daily.weather_code[i + 1]} className="size-7" />
            <span className="font-medium">{degrees(daily.temperature_2m_max[i + 1])}</span>
            <span className="opacity-60">{degrees(daily.temperature_2m_min[i + 1])}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

function Local({ url }: { url: string }) {
  const atom = feeds(url)
  const status = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  const forecast = Option.getOrUndefined(AsyncResult.value(status))

  if (forecast && "current" in forecast) return <Report forecast={forecast} />

  return (
    <div className={column}>
      <WidgetHead icon={CloudIcon} tone="text-sky-500" title="Weather" />
      {status._tag === "Failure" ?
        (
          <div role="status" className="flex flex-wrap items-center gap-2 text-xs">
            Can’t reach Open-Meteo.
            <Button size="xs" variant="secondary" onClick={() => retry()}>Retry</Button>
          </div>
        ) :
        <p className="text-xs opacity-75">Loading…</p>}
    </div>
  )
}

/** @internal */
export function Weather({ kind, settings, preview, sample, active, onConfigure }: NativeProps) {
  const url = endpoint(kind, settings)

  if (sample || preview) return <Report forecast={example} />
  if (url && settings.allowed === "yes") return active && <Local url={url} />

  return (
    <div className={column}>
      <WidgetHead icon={CloudIcon} tone="text-sky-500" title="Weather" />
      <Invite icon={CloudIcon} text="Shows the weather where you are.">
        <Button size="sm" variant="secondary" onClick={onConfigure}>Set location</Button>
      </Invite>
    </div>
  )
}
