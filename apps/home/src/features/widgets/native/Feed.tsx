/**
 * Fixed public feeds. Changing the location or account turns off further requests until the owner opts in again.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { CloudIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { Switch } from "@envoyos/ui/switch"
import { Effect, Option, Schema } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"

import { bounded, type NativeProps } from "./types.ts"

/** @internal */
export function coordinates(settings: Record<string, string>) {
  const lat = bounded(settings.latitude, -90, 90, NaN)
  const lon = bounded(settings.longitude, -180, 180, NaN)

  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null
}

function endpoint(kind: string, settings: Record<string, string>) {
  if (kind === "weather" || kind === "sun") {
    const site = coordinates(settings)

    return site
      ? "https://api.open-meteo.com/v1/forecast?latitude=" + site.lat.toFixed(2) + "&longitude=" + site.lon.toFixed(2) +
        "&current=temperature_2m,wind_speed_10m,cloud_cover"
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

/** @internal */
export function FeedSettings({ kind, settings, save, preview }: NativeProps) {
  const location = kind === "sun" || kind === "weather"
  const field = (key: string, label: string) => (
    <Label className="grid flex-1 gap-1">
      {label}
      <Input
        maxLength={140}
        value={settings[key] ?? ""}
        onChange={(e) => save({ ...settings, [key]: e.target.value, allowed: "no" })}
      />
    </Label>
  )
  const ready = !!endpoint(kind, settings)

  return (
    <div className="grid gap-2 text-xs">
      {location
        ? <div className="flex gap-2">{field("latitude", "Latitude")}{field("longitude", "Longitude")}</div>
        : field("account", kind === "github" ? "GitHub username" : "GitHub repository (owner/repo)")}
      {!ready && location && <p>Use decimal degrees, for example 35.31 and 139.54.</p>}
      {!ready && !location && settings.account && <p>Check the spelling and remove any spaces or links.</p>}
      {kind === "sun" ?
        <p>Coordinates sync with your settings. Times use your device’s time zone.</p> :
        preview ?
        <p>Preview uses sample readings.</p> :
        (
          <>
            <Label className="flex justify-between">
              {location ? "Send coordinates to Open-Meteo" : "Read public records from GitHub"}
              <Switch
                disabled={!ready}
                checked={ready && settings.allowed === "yes"}
                onCheckedChange={(enabled) => save({ ...settings, allowed: enabled ? "yes" : "no" })}
              />
            </Label>
            <p>
              When visible, refresh every 15 minutes. {location
                ? "Requests include coordinates rounded to two decimal places."
                : "GitHub receives the name you enter."}
            </p>
          </>
        )}
    </div>
  )
}

const weather = Schema.Struct({
  current: Schema.Struct({ temperature_2m: Schema.Finite, wind_speed_10m: Schema.Finite, cloud_cover: Schema.Finite })
})
const events = Schema.Array(Schema.Struct({ type: Schema.String, repo: Schema.Struct({ name: Schema.String }) }))
const deployments = Schema.Array(Schema.Struct({ environment: Schema.String, ref: Schema.String, sha: Schema.String }))

const read = Effect.fnUntraced(function*(url: string) {
  const response = yield* Effect.tryPromise((signal) =>
    fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal })
  )

  if (!response.ok) return yield* Effect.fail("Unavailable")

  const payload: unknown = yield* Effect.tryPromise(() => response.json())

  if (url.startsWith("https://api.open-meteo.com/")) {
    return (yield* Schema.decodeUnknownEffect(weather)(payload)).current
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

const feeds = Atom.family((url: string) =>
  Atom.make((get) => {
    const timer = setTimeout(() => get.refreshSelf(), 900000)
    get.addFinalizer(() => clearTimeout(timer))

    return read(url).pipe(Effect.timeout("10 seconds"))
  }).pipe(Atom.setIdleTTL(0))
)

type Report = Effect.Success<ReturnType<typeof read>>

function Reading({ report, title, sample }: { report: Report; title: string; sample?: boolean }) {
  if (!Array.isArray(report)) {
    return (
      <div className="flex size-full flex-col justify-center gap-1">
        <div className="flex items-center gap-2 text-2xl font-medium tabular-nums">
          <CloudIcon className="text-sky-500" size={30} />
          {report.temperature_2m}°C
        </div>
        <div className="text-xs">{report.cloud_cover}% cloud cover</div>
        <div className="flex flex-wrap justify-between gap-1 text-[11px] opacity-80">
          <span>Wind {report.wind_speed_10m} km/h</span>
          {sample
            ? <span>Open-Meteo</span>
            : <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>}
        </div>
      </div>
    )
  }

  return (
    <div className="grid max-h-full gap-1 overflow-y-auto text-xs">
      <div className="mb-1 truncate font-medium">{title}</div>
      {!report.length && <p>No public entries.</p>}
      {report.map((item, i) => (
        <div key={i} className="grid min-w-0 border-t border-current/10 py-1">
          <span className="truncate">{item.name}</span>
          <span className="truncate text-[11px] opacity-70">{item.caption}</span>
        </div>
      ))}
    </div>
  )
}

function PublicFeed({ url, title }: { url: string; title: string }) {
  const atom = feeds(url)
  const status = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  const result = Option.getOrUndefined(AsyncResult.value(status))

  return (
    <div className="size-full overflow-auto text-xs">
      {status._tag === "Failure" && (
        <p role="status">
          {result ? "Last reading" : "Feed unavailable"} <Button size="xs" onClick={() => retry()}>Retry</Button>
        </p>
      )}
      {result ? <Reading report={result} title={title} /> : status._tag !== "Failure" && "Checking…"}
    </div>
  )
}

/** @internal */
export function Feed({ kind, settings, preview, sample, active }: NativeProps) {
  const url = endpoint(kind, settings)
  const title = kind === "deployments" ? "Deployments" : "GitHub activity"

  if (sample || preview) {
    const report = kind === "weather"
      ? { temperature_2m: 23, wind_speed_10m: 9, cloud_cover: 32 }
      : kind === "deployments"
      ? [{ name: "Production", caption: "main 8a3bf22" }, { name: "Staging", caption: "dev 129ee15" }]
      : [{ name: "studio/journal", caption: "Push" }, { name: "studio/drive", caption: "Pull request" }]

    return (
      <div className="relative size-full">
        <Reading report={report} title={title} sample />
        <span className="absolute top-0 right-0 text-[10px] opacity-70">Sample</span>
      </div>
    )
  }

  if (!url || settings.allowed !== "yes") {
    return <p className="text-xs">Connect {kind === "weather" ? "Open-Meteo" : "GitHub"} in widget settings.</p>
  }

  return active
    ? <PublicFeed url={url} title={settings.account} />
    : <span className="text-xs">{kind === "weather" ? "Weather" : title} paused</span>
}
