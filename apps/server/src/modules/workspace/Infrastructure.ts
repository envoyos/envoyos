/**
 * Owner-visible provider selection. Only allowlisted names and diagnostic outcomes leave the server.
 * @stability experimental
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { connectValkey } from "@envoyos/cache/CacheConfig"
import { externalReports } from "@envoyos/recovery/External"
import { summary } from "@envoyos/recovery/Health"
import { externalStatus } from "@envoyos/search/External"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { read } from "@envoyos/telemetry/operations/Diagnostics"
import { Clock, Config, Effect, FileSystem, Option, Path, Redacted } from "effect"

import { serviceUsage } from "./ServiceUsage.ts"

const lastSuccess = new Map<string, number>()
const service = ["PROCESSING_URL", "PROCESSING_TOKEN"]
const redis = ["VALKEY_PASSWORD|VALKEY_PASSWORD_FILE"]
const options = [
  ["Observability", "TELEMETRY", {
    local: [],
    grafana: ["TELEMETRY_ENDPOINT", "PROMETHEUS_URL", "LOKI_URL", "TEMPO_URL"],
    axiom: ["TELEMETRY_ENDPOINT", "AXIOM_READ_TOKEN", "AXIOM_DOMAIN", "AXIOM_LOGS", "AXIOM_TRACES"]
  }],
  ["Object storage", "STORAGE", {
    local: ["S3_SECRET|STORAGE_DIRECTORY"],
    file: ["STORAGE_FILE"],
    r2: [],
    s3: [],
    minio: []
  }],
  ["Email", "EMAIL", {
    off: [],
    resend: ["EMAIL_FROM", "RESEND_API_KEY"],
    postmark: ["EMAIL_FROM", "POSTMARK_TOKEN"],
    ses: ["EMAIL_FROM", "SES_REGION", "SMTP_USER", "SMTP_PASSWORD"],
    smtp: ["EMAIL_FROM", "SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"]
  }],
  ["Cache", "CACHE", { memory: [], redis, valkey: redis }],
  ["Backups", "BACKUP", { off: [], isolated: [], external: [] }],
  ["Embeddings", "EMBEDDINGS", { gateway: [], ollama: [], fixtures: ["AI_FIXTURE_ORIGIN"] }],
  ["Search", "SEARCH", {
    postgres: [],
    meilisearch: ["SEARCH_URL", "SEARCH_INDEX", "SEARCH_KEY"],
    typesense: ["SEARCH_URL", "SEARCH_INDEX", "SEARCH_KEY"]
  }],
  ["Realtime", "REALTIME", { "in-process": [], valkey: redis, nats: ["NATS_URL"] }],
  ["Credentials", "SECRETS", {
    database: ["VAULT_FILE"],
    vault: ["VAULT_KV_URL", "VAULT_TOKEN"],
    kms: ["KMS_REGION", "KMS_KEY_ID", "KMS_RING"]
  }],
  ["Rate limits", "RATE_LIMIT", { memory: [], valkey: redis, postgres: [] }],
  ["Media", "MEDIA", {
    sharp: [],
    ffmpeg: [],
    remote: service,
    cloudflare: ["CLOUDFLARE_IMAGES_URL", "CLOUDFLARE_IMAGES_TOKEN"]
  }],
  ["Error reports", "ERROR", {
    internal: [],
    sentry: ["ERROR_DSN"],
    axiom: ["AXIOM_DOMAIN", "AXIOM_ERRORS", "AXIOM_ERROR_TOKEN"]
  }],
  ["PDF", "PDF", { local: [], external: service }],
  ["OCR", "OCR", { tesseract: [], google: ["GOOGLE_VISION_KEY"], intelligence: [] }],
  ["Geocoding", "GEOCODING", {
    off: [],
    nominatim: ["NOMINATIM_URL", "NOMINATIM_USER_AGENT"],
    google: ["GOOGLE_MAPS_KEY"],
    mapbox: ["MAPBOX_TOKEN"]
  }],
  ["SMS", "SMS", { off: [], twilio: ["TWILIO_SID", "TWILIO_TOKEN", "TWILIO_FROM"], sns: ["SNS_REGION"] }],
  ["Upload scanning", "SCAN", { off: [], clamav: [], managed: service }],
  ["Public assets", "CDN", { direct: [], cloudflare: ["CDN_ORIGIN"], "self-hosted": ["CDN_ORIGIN"] }]
] as const

// Local processors run these executables. The server image does not ship them.
const executables: Readonly<Record<string, string>> = {
  "SCAN:clamav": "clamscan",
  "OCR:tesseract": "tesseract",
  "PDF:local": "pdftoppm",
  "MEDIA:ffmpeg": "ffmpeg"
}

const installed = Effect.fnUntraced(function*(name: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directories = (yield* Config.String("PATH").pipe(Config.withDefault(""))).split(":").filter(Boolean)
  const found = yield* Effect.findFirst(
    directories,
    (directory) => fs.exists(path.join(directory, name)).pipe(Effect.orElseSucceed(() => false))
  )

  return Option.isSome(found)
}, Effect.provide(NodeServices.layer))

const configured = Effect.fnUntraced(function*(key: string) {
  const value = yield* Config.option(Config.Redacted(key))
  return Option.isSome(value) && Redacted.value(value.value).length > 0
})

const ping = Effect.scoped(Effect.flatMap(connectValkey, (client) => Effect.andThen(client.ready, client.send("PING"))))

/** @internal */
export const infrastructure = Effect.gen(function*() {
  const cache = yield* Config.String("CACHE_PROVIDER").pipe(Config.withDefault("memory"))
  const mounted = yield* configured("STORAGE_FILE")
  const email = (yield* configured("EMAIL_FROM")) || (yield* configured("RESEND_API_KEY"))
  const reports = yield* configured("BACKUP_REPORTS")
  const backup = yield* Config.Boolean("BACKUP_ENABLED").pipe(Config.withDefault(false))
  const usage = yield* serviceUsage(yield* configured("TELEGRAM_BOT_TOKEN"))
  const checks = yield* Effect.forEach(options, ([name, key, providers]) => Effect.gen(function*() {
    const fallback = key === "REALTIME" && cache !== "memory"
      ? "valkey"
      : key === "STORAGE" && mounted
      ? "file"
      : key === "EMAIL" && email
      ? "resend"
      : Object.keys(providers)[0]
    const provider = key === "BACKUP"
      ? (reports ? "external" : backup ? "isolated" : "off")
      : yield* Config.String(key + "_PROVIDER").pipe(
        Config.withDefault(fallback),
        // The processors treat an empty scanner or geocoder setting as off.
        Config.map((value) => value === "" && (key === "SCAN" || key === "GEOCODING") ? "off" : value)
      )
    if (!Object.hasOwn(providers, provider)) {
      return { name, provider: "Unknown", status: "Invalid", detail: "Check " + key + "_PROVIDER" }
    }
    const row = { name, provider }
    if (provider === "off") return { ...row, status: "Off", detail: "Not enabled" }
    if (key === "BACKUP" && provider === "external") {
      const receipts = yield* externalReports
      const checks = Object.entries(receipts).filter(([key]) => key.endsWith("_status"))
      const points = checks.filter(([key]) => key.endsWith("_snapshot_status"))
      if (points.length && points.every(([, status]) => status === -1)) {
        return { ...row, status: "Pending", detail: "Waiting for the first backup. No verified recovery point yet." }
      }
      const errors = checks.filter(([, status]) => status !== 1)
      return errors.length || !checks.length
        ? { ...row, status: "Incomplete", detail: "Inspect snapshot, repository and restore evidence in Backups" }
        : { ...row, status: "Reported", detail: "Scheduled recovery checks passed" }
    }
    if (key === "BACKUP") {
      const health = yield* summary.pipe(Effect.timeout("4 seconds"), Effect.result)
      if (health._tag === "Failure") return { ...row, status: "Unavailable", detail: "Read check failed" }
      const age = health.success.backup_age_seconds
      return age < 0
        ? { ...row, status: "Incomplete", detail: "No verified backup" }
        : { ...row, status: "Reported", detail: Math.floor(age / 3600) + "h since last verified backup" }
    }
    const requirements: ReadonlyArray<string> = Reflect.get(providers, provider)
    const missing = yield* Effect.filter(
      requirements,
      (field) => Effect.map(Effect.forEach(field.split("|"), configured), (values) => !values.some(Boolean))
    )
    if (missing.length) return { ...row, status: "Incomplete", detail: "Missing " + missing.join(", ") }
    const executable = executables[key + ":" + provider]
    if (executable && !(yield* installed(executable))) {
      if ((key === "OCR" || key === "PDF") && !(yield* configured(key + "_PROVIDER"))) {
        // Upload OCR also renders the first page of PDFs, even if previews are disabled.
        const required = (yield* Config.Boolean("UPLOAD_OCR").pipe(Config.withDefault(false))) ||
          (key === "PDF" && (yield* Config.Boolean("UPLOAD_PREVIEWS").pipe(Config.withDefault(false))))
        if (!required) return { ...row, status: "Off", detail: "Optional processor not installed" }
      }
      return { ...row, status: "Incomplete", detail: "Install " + executable + " on the server" }
    }
    const check = Effect.gen(function*() {
      if (key === "STORAGE") {
        const storage = yield* StorageProvider
        yield* storage.list(storage.locations.includes("primary") ? "primary" : storage.primary, "health/")
        return provider === "local" && !storage.locations.includes("primary")
          ? "Local files readable"
          : "Bucket reachable"
      }
      if (key === "TELEMETRY") {
        yield* Effect.all([read({ kind: "logs" }, "5m"), read({ kind: "search", mode: "all" }, "5m")], {
          concurrency: 2
        })
        return "Logs and traces readable"
      }
      if (key === "SEARCH") return yield* externalStatus
      if (provider === "valkey" || provider === "redis") {
        yield* ping
        return "Broker reachable"
      }
    })
    const outcome = yield* check.pipe(Effect.timeout("4 seconds"), Effect.result)
    if (outcome._tag === "Failure") return { ...row, status: "Unavailable", detail: "Read check failed" }
    if (!outcome.success) return { ...row, status: "Configured", detail: "Configuration only" }
    return { ...row, status: "Connected", detail: outcome.success }
  }), { concurrency: 4 })

  const at = yield* Clock.currentTimeMillis
  return [...usage.rows, ...checks].map((row) => {
    const key = row.name + "/" + row.provider
    if (row.status === "Connected" || row.status === "Reported") lastSuccess.set(key, at)
    return { ...row, apps: usage.dependents(row.name), lastSuccess: lastSuccess.get(key) ?? null }
  })
})
