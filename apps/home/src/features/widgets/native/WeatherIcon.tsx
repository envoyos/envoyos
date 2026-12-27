/**
 * The conditions Open-Meteo reports, as words and as a small picture.
 * @stability unstable
 * @since 0.0.1
 */

type Sky = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm"

// WMO weather interpretation codes, by the first code of each group.
const conditions: ReadonlyArray<readonly [from: number, sky: Sky, name: string]> = [
  [95, "storm", "Thunderstorm"],
  [85, "snow", "Snow showers"],
  [80, "rain", "Showers"],
  [71, "snow", "Snow"],
  [61, "rain", "Rain"],
  [51, "rain", "Drizzle"],
  [45, "fog", "Fog"],
  [3, "cloudy", "Overcast"],
  [2, "partly", "Partly cloudy"],
  [1, "partly", "Mostly clear"],
  [0, "clear", "Clear"]
]

/** @internal */
export function conditionOf(code: number) {
  const [, sky, name] = conditions.find(([from]) => code >= from) ?? conditions[conditions.length - 1]

  return { sky, name }
}

const rays = Array.from({ length: 8 }, (_, i) => i * 45)

const falling = {
  rain: "M17 38l-2 5M25 38l-2 5M33 38l-2 5",
  snow: "M16 40h.01M24 43h.01M32 40h.01",
  storm: "M25 35l-4 6h5l-4 6"
}

/** @internal */
export function WeatherIcon({ code, night = false, className }: { code: number; night?: boolean; className: string }) {
  const { sky } = conditionOf(code)
  const light = sky === "clear" || sky === "partly"
  const drop = falling[sky as keyof typeof falling]

  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className} fill="none" strokeLinecap="round">
      {light && (
        <g transform={sky === "clear" ? "translate(24 24) scale(1.35)" : "translate(31 17)"}>
          {night
            ? <path d="M4 -9A9.5 9.5 0 1 0 9 5A8 8 0 0 1 4 -9Z" className="fill-indigo-300" />
            : (
              <>
                <circle r="7.5" className="fill-amber-400" />
                {rays.map((angle) => (
                  <path
                    key={angle}
                    d="M0 -11v-3"
                    transform={"rotate(" + angle + ")"}
                    className="stroke-amber-400"
                    strokeWidth="2.2"
                  />
                ))}
              </>
            )}
        </g>
      )}
      {sky !== "clear" && (
        <path
          d="M14 36a8 8 0 0 1-.6-16A10.5 10.5 0 0 1 33.6 21.6A7.3 7.3 0 0 1 33 36Z"
          transform={light ? "translate(-3 5)" : "translate(0 -3)"}
          className={sky === "storm"
            ? "fill-slate-500 dark:fill-slate-400"
            : "fill-white stroke-slate-300 dark:fill-slate-200 dark:stroke-none"}
        />
      )}
      {sky === "fog" && <path d="M13 38h22M17 43h14" className="stroke-slate-400" strokeWidth="2.4" />}
      {drop && (
        <path
          d={drop}
          strokeLinejoin="round"
          strokeWidth={sky === "snow" ? 4 : 2.6}
          className={sky === "storm" ? "stroke-amber-400" : sky === "snow" ? "stroke-sky-200" : "stroke-sky-500"}
        />
      )}
    </svg>
  )
}
