/**
 * Fixed public feeds. Changing the location or account turns off further requests until the owner opts in again.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { CloudIcon, DeployIcon, GitCommitVerticalIcon, SunIcon } from "@envoyos/ui/icons"
import { InfoTip } from "@envoyos/ui/info-tip"
import { Input } from "@envoyos/ui/input"
import { SettingsRow } from "@envoyos/ui/settings-list"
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
  const field = (key: string, title: string, hint?: string) => (
    <SettingsRow title={title} hint={hint}>
      <Input
        className="w-44"
        aria-label={title}
        maxLength={140}
        value={settings[key] ?? ""}
        onChange={(e) => save({ ...settings, [key]: e.target.value, allowed: "no" })}
      />
    </SettingsRow>
  )
  const ready = !!endpoint(kind, settings)

  return (
    <>
      {location
        ? (
          <>
            {field("latitude", "Latitude", ready ? undefined : "For example 35.31.")}
            {field("longitude", "Longitude", ready ? undefined : "For example 139.54.")}
          </>
        )
        : field(
          "account",
          kind === "github" ? "GitHub username" : "GitHub repository",
          !ready && settings.account
            ? "Check the spelling and remove any spaces or links."
            : kind === "github"
            ? undefined
            : "As owner/repo."
        )}
      {kind !== "sun" && !preview && (
        <SettingsRow
          title={
            <>
              {location ? "Get weather from Open-Meteo" : "Read from GitHub"}
              <InfoTip label="What this sends">
                {location
                  ? "Your coordinates, rounded to two decimal places, every 15 minutes while the widget is visible."
                  : "The name you enter, every 15 minutes while the widget is visible. It reads public records only."}
              </InfoTip>
            </>
          }
        >
          <Switch
            aria-label={location ? "Get weather from Open-Meteo" : "Read from GitHub"}
            disabled={!ready}
            checked={ready && settings.allowed === "yes"}
            onCheckedChange={(enabled) => save({ ...settings, allowed: enabled ? "yes" : "no" })}
          />
        </SettingsRow>
      )}
    </>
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

function Reading({ report, title, sample, kind }: { report: Report; title: string; sample?: boolean; kind: string }) {
  if (!Array.isArray(report)) {
    return (
      <div className="flex min-h-full flex-col justify-center gap-1">
        <div className="flex flex-wrap items-center gap-2 text-[clamp(24px,15cqw,52px)] leading-tight font-medium tracking-tight tabular-nums">
          {report.temperature_2m}°C
          <span aria-hidden className="relative ml-auto hidden h-11 w-14 @min-[180px]:block">
            {report.cloud_cover < 80 && (
              <SunIcon size={32} className="absolute top-0 right-1 fill-amber-300 text-amber-500" />
            )}
            {report.cloud_cover > 10 && (
              <CloudIcon className="absolute bottom-0 left-0 fill-sky-100 text-sky-500" size={34} />
            )}
          </span>
        </div>
        <div className="text-xs">{report.cloud_cover}% cloud cover</div>
        <div className="flex flex-wrap justify-between gap-1 text-[11px] opacity-80">
          <span>Wind {report.wind_speed_10m} km/h</span>
          {sample
            ? <span>Open-Meteo sample</span>
            : <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>}
        </div>
      </div>
    )
  }

  return (
    <div className="grid max-h-full grid-cols-1 gap-1 overflow-y-auto overscroll-contain text-xs">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium @min-[180px]:text-[13px]">
        {kind === "deployments"
          ? <DeployIcon size={16} className="text-teal-500" />
          : <GitCommitVerticalIcon size={16} className="text-violet-500" />}
        <span className="min-w-0 truncate">{title}</span>
        {sample && <span className="ml-auto hidden pr-2 text-[10px] opacity-70 @min-[180px]:block">Sample</span>}
      </div>
      {!report.length && <p>No public entries.</p>}
      {report.map((item, i) => (
        <div key={i} className="grid min-w-0 gap-1 border-t border-current/10 py-1.5 @min-[180px]:py-2.5">
          <span className="truncate font-medium" title={item.name}>{item.name}</span>
          <span className="truncate text-xs opacity-75" title={item.caption}>{item.caption}</span>
        </div>
      ))}
    </div>
  )
}

function PublicFeed({ url, title, kind }: { url: string; title: string; kind: string }) {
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
      {result ? <Reading kind={kind} report={result} title={title} /> : status._tag !== "Failure" && "Checking…"}
    </div>
  )
}

/** @internal */
export function Feed({ kind, settings, preview, sample, active, onConfigure }: NativeProps) {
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
        <Reading kind={kind} report={report} title={title} sample />
        {kind === "weather" && (
          <span className="absolute top-0 right-3 hidden text-[10px] opacity-70 @min-[320px]:block">Sample</span>
        )}
      </div>
    )
  }

  if (!url || settings.allowed !== "yes") {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-2 text-center text-xs">
        {kind === "weather"
          ? <CloudIcon size={22} className="text-sky-500" />
          : kind === "github"
          ? <GitCommitVerticalIcon size={22} />
          : <DeployIcon size={22} />}
        <p>{kind === "weather" ? "Local weather" : title}</p>
        <Button size="sm" variant="secondary" className="h-auto whitespace-normal py-1" onClick={onConfigure}>
          Connect {kind === "weather" ? "Open-Meteo" : "GitHub"}
        </Button>
      </div>
    )
  }

  return active
    ? <PublicFeed kind={kind} url={url} title={settings.account} />
    : <span className="text-xs">{kind === "weather" ? "Weather" : title} paused</span>
}
