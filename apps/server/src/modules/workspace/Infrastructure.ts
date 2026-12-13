/**
 * Owner-visible provider selection. Only allowlisted names and diagnostic outcomes leave the server.
 * @stability experimental
 * @since 0.0.1
 */
import { connect } from "@envoyos/cache/Valkey"
import { summary } from "@envoyos/recovery/Health"
import { externalStatus } from "@envoyos/search/External"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { read } from "@envoyos/telemetry/operations/Diagnostics"
import { Config, Effect, Option, Redacted } from "effect"

const service = ["PROCESSING_URL", "PROCESSING_TOKEN"]
const redis = ["VALKEY_PASSWORD|VALKEY_PASSWORD_FILE"]
const options = [
  ["Observability", "TELEMETRY", {
    local: [],
    grafana: ["TELEMETRY_ENDPOINT", "PROMETHEUS_URL", "LOKI_URL", "TEMPO_URL"],
    axiom: ["TELEMETRY_ENDPOINT", "AXIOM_READ_TOKEN", "AXIOM_DOMAIN", "AXIOM_LOGS", "AXIOM_TRACES"]
  }],
  ["Object storage", "STORAGE", { local: ["S3_SECRET"], file: ["STORAGE_FILE"], r2: [], s3: [], minio: [] }],
  ["Email", "EMAIL", {
    resend: ["EMAIL_FROM", "RESEND_API_KEY"],
    postmark: ["EMAIL_FROM", "POSTMARK_TOKEN"],
    ses: ["EMAIL_FROM", "SES_REGION", "SMTP_USER", "SMTP_PASSWORD"],
    smtp: ["EMAIL_FROM", "SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"]
  }],
  ["Cache", "CACHE", { memory: [], redis, valkey: redis }],
  ["Backups", "BACKUP", { off: [], isolated: [] }],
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

const configured = Effect.fnUntraced(function*(key: string) {
  const value = yield* Config.option(Config.Redacted("ENVOYOS_" + key))
  return Option.isSome(value) && Redacted.value(value.value).length > 0
})

const ping = Effect.scoped(Effect.flatMap(connect, (client) => client.send("PING")))

/** @internal */
export const infrastructure = Effect.gen(function*() {
  const cache = yield* Config.String("ENVOYOS_CACHE_PROVIDER").pipe(Config.withDefault("memory"))
  const mounted = yield* configured("STORAGE_FILE")
  const backup = yield* Config.Boolean("ENVOYOS_BACKUP_ENABLED").pipe(Config.withDefault(false))
  return yield* Effect.forEach(options, ([name, key, providers]) => Effect.gen(function*() {
    const fallback = key === "REALTIME" && cache !== "memory"
      ? "valkey"
      : key === "STORAGE" && mounted
      ? "file"
      : Object.keys(providers)[0]
    const provider = key === "BACKUP"
      ? (backup ? "isolated" : "off")
      : yield* Config.String("ENVOYOS_" + key + "_PROVIDER").pipe(Config.withDefault(fallback))
    if (!Object.hasOwn(providers, provider)) {
      return { name, provider: "Unknown", status: "Invalid", detail: "Check ENVOYOS_" + key + "_PROVIDER" }
    }
    const row = { name, provider }
    if (provider === "off") return { ...row, status: "Off", detail: "Not enabled" }
    const requirements: ReadonlyArray<string> = Reflect.get(providers, provider)
    const missing = yield* Effect.filter(
      requirements,
      (field) => Effect.map(Effect.forEach(field.split("|"), configured), (values) => !values.some(Boolean))
    )
    if (missing.length) return { ...row, status: "Incomplete", detail: "Missing " + missing.join(", ") }
    const check = Effect.gen(function*() {
      if (key === "STORAGE") {
        const storage = yield* StorageProvider
        yield* storage.list(storage.primary, "health/")
        return "Bucket reachable"
      }
      if (key === "TELEMETRY") {
        yield* Effect.all([read({ kind: "logs" }, "5m"), read({ kind: "search", mode: "all" }, "5m")], {
          concurrency: 2
        })
        return "Logs and traces readable"
      }
      if (key === "BACKUP") {
        const health = yield* summary
        return health.backup_age_seconds < 0
          ? "No backup reported"
          : Math.floor(health.backup_age_seconds / 3600) + "h since last backup"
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
    return { ...row, status: key === "BACKUP" ? "Reported" : "Connected", detail: outcome.success }
  }), { concurrency: 4 })
})
