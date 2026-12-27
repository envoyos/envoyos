/**
 * Fixed public feeds. Changing the location or account turns off further requests until the owner opts in again.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { coordinates } from "./location.ts"

/**
 * The public address a widget reads, or an empty string while its settings are incomplete.
 * @internal
 */
export function endpoint(kind: string, settings: Record<string, string>) {
  if (kind === "weather" || kind === "sun") {
    const site = coordinates(settings)

    return site
      ? "https://api.open-meteo.com/v1/forecast?latitude=" + site.lat.toFixed(2) + "&longitude=" + site.lon.toFixed(2) +
        "&current=temperature_2m,wind_speed_10m,weather_code,is_day" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=6&timezone=auto"
      : ""
  }

  const account = settings.account?.trim() ?? ""

  if (kind === "github" && /^[a-zA-Z0-9-]{1,39}$/.test(account)) {
    return "https://api.github.com/users/" + account + "/events/public?per_page=6"
  }
  if (kind === "deployments" && /^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_-][.a-zA-Z0-9_-]{0,99}$/.test(account)) {
    return "https://api.github.com/repos/" + account + "/deployments?per_page=6"
  }

  return ""
}

const Numbers = Schema.Array(Schema.Finite)

/** @internal */
export const Forecast = Schema.Struct({
  current: Schema.Struct({
    temperature_2m: Schema.Finite,
    wind_speed_10m: Schema.Finite,
    weather_code: Schema.Finite,
    is_day: Schema.Finite
  }),
  daily: Schema.Struct({
    time: Schema.Array(Schema.String),
    weather_code: Numbers,
    temperature_2m_max: Numbers,
    temperature_2m_min: Numbers
  })
})

/** @internal */
export type Forecast = typeof Forecast.Type

/** @internal */
export type FeedEntry = { name: string; caption: string }

const events = Schema.Array(Schema.Struct({ type: Schema.String, repo: Schema.Struct({ name: Schema.String }) }))
const deployments = Schema.Array(Schema.Struct({ environment: Schema.String, ref: Schema.String, sha: Schema.String }))

const read = Effect.fnUntraced(function*(url: string) {
  const response = yield* Effect.tryPromise((signal) =>
    fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal })
  )

  if (!response.ok) return yield* Effect.fail("Unavailable")

  const payload: unknown = yield* Effect.tryPromise(() => response.json())

  if (url.startsWith("https://api.open-meteo.com/")) {
    return yield* Schema.decodeUnknownEffect(Forecast)(payload)
  }

  if (url.includes("/deployments?")) {
    const items = yield* Schema.decodeUnknownEffect(deployments)(payload)

    return items.map((item) => ({ name: item.environment, caption: item.ref + " " + item.sha.slice(0, 7) }))
  }

  const items = yield* Schema.decodeUnknownEffect(events)(payload)

  return items.map((item) => ({
    name: item.repo.name,
    caption: item.type.replace(/Event$/, "").replace(/([a-z])([A-Z])/g, "$1 $2")
  }))
})

/**
 * Reads an address now and every 15 minutes while a widget shows it.
 * @internal
 */
export const feeds = Atom.family((url: string) =>
  Atom.make((get) => {
    const timer = setTimeout(() => get.refreshSelf(), 900000)
    get.addFinalizer(() => clearTimeout(timer))

    return read(url).pipe(Effect.timeout("10 seconds"))
  }).pipe(Atom.setIdleTTL(0))
)
