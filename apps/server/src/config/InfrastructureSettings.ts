/**
 * Provider selections and the presence of their settings, for the owner's infrastructure overview.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option, Redacted } from "effect"

const service = ["PROCESSING_URL", "PROCESSING_TOKEN"]
const redis = ["VALKEY_PASSWORD|VALKEY_PASSWORD_FILE"]

/**
 * Each owner-visible service, its `<KEY>_PROVIDER` prefix, and the settings each provider needs. `A|B` means either
 * setting satisfies the requirement.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const providerOptions = [
  ["Observability", "TELEMETRY", {
    local: [],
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
  ["Backups", "BACKUP", { off: [], external: [] }],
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

// Settings the overview checks besides the provider requirements.
const extras = ["STORAGE_FILE", "EMAIL_FROM", "RESEND_API_KEY", "BACKUP_REPORTS", "TELEGRAM_BOT_TOKEN"]

const make = Effect.gen(function*() {
  const names = new Set(extras)
  const providers: Record<string, string> = {}

  for (const [, key, choices] of providerOptions) {
    const selected = yield* Config.option(Config.String(key + "_PROVIDER"))

    if (Option.isSome(selected)) providers[key] = selected.value
    for (const fields of Object.values<ReadonlyArray<string>>(choices)) {
      for (const field of fields) for (const name of field.split("|")) names.add(name)
    }
  }

  const configured = new Set<string>()
  for (const name of names) {
    const value = yield* Config.option(Config.Redacted(name))

    if (Option.isSome(value) && Redacted.value(value.value).length > 0) configured.add(name)
  }

  const path = (yield* Config.String("PATH").pipe(Config.withDefault(""))).split(":").filter(Boolean)

  return {
    providers: providers as Readonly<Record<string, string>>,
    configured: configured as ReadonlySet<string>,
    path
  }
})

/**
 * The raw `<KEY>_PROVIDER` selections, the names of the settings that hold a non-empty value, and the executable
 * search path. Values never leave this service.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class InfrastructureSettings extends Context.Service<InfrastructureSettings, Effect.Success<typeof make>>()(
  "@envoyos/server/InfrastructureSettings"
) {
  static readonly layer = Layer.effect(InfrastructureSettings, make)
}
