/**
 * Read private deployment inputs and emit only approved public values to the edge.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { corePoolLimit, enginePoolLimit } from "@envoyos/database/DatabaseConfig"
import { brandingKeys, resolveBranding } from "@envoyos/protocol/Branding"
import { DomainName } from "@envoyos/protocol/Domains"
import { ReleaseStatus } from "@envoyos/protocol/Installation"
import { Config, ConfigProvider, Effect, FileSystem, Path, Redacted, Schema } from "effect"

import { HostStateInvalid } from "./HostError.ts"

/**
 * Host settings read from the Compose environment, with defaults.
 * @internal
 */
export const composeSettings = {
  OS_LOG_MAX_SIZE_MB: Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1024 })),
    "OS_LOG_MAX_SIZE_MB"
  ).pipe(Config.withDefault(10)),
  OS_LOG_MAX_FILES: Config.schema(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })), "OS_LOG_MAX_FILES")
    .pipe(Config.withDefault(3)),
  OS_VALKEY_MEMORY_MB: Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 32, maximum: 16384 })),
    "OS_VALKEY_MEMORY_MB"
  ).pipe(Config.withDefault(128)),
  // An IANA name the backup container's tzdata resolves. Intl also accepts offsets such as `+05:30`, which TZ does not.
  OS_BACKUP_ZONE: Config.schema(
    Schema.String.check(Schema.makeFilter((zone) => /^[A-Za-z][\w+-]*(?:\/[\w+-]+)*$/.test(zone) && knownZone(zone))),
    "OS_BACKUP_ZONE"
  ).pipe(Config.withDefault("UTC")),
  OS_BACKUP_HOUR: Config.schema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 23 })), "OS_BACKUP_HOUR")
    .pipe(Config.withDefault(3))
}

// `Intl.supportedValuesOf` omits `UTC` and current names such as `Asia/Kolkata`, so ask the formatter instead.
function knownZone(zone: string) {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone !== ""
  } catch {
    return false
  }
}

const hostKeys = [
  "OS_UPDATE_CHANNEL",
  "OS_UPDATE_MODE",
  "OS_UPDATE_FEED",
  "OS_PORT",
  "OS_HTTPS",
  "OS_HTTPS_APPS",
  "OS_ROUTING",
  "OS_VALKEY",
  "OS_HEARTBEAT_URL",
  ...Object.keys(composeSettings)
]
const reserved = ["DOMAIN", "DISABLED", "ROLE", "FIXTURES", "ENVIRONMENT", "OS_CONTROL_DIR", "OS_ASSET_REVISION"]

/**
 * The validated installation settings.
 * @internal
 */
export const settings = Schema.Struct({
  domain: DomainName,
  feed: Schema.String.check(Schema.makeFilter((text) => {
    const url = URL.parse(text)
    if (/[\s#]/.test(text) || !url || url.username || url.password || url.search || url.hash) return false
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
  })),
  project: Schema.String.check(Schema.isPattern(/^os-[a-f0-9]{16}$/)),
  port: Schema.Int.check(Schema.isBetween({ minimum: 1024, maximum: 65535 })),
  channel: ReleaseStatus.fields.channel,
  mode: ReleaseStatus.fields.mode,
  valkey: Schema.Boolean
})

/**
 * Decoded installation settings.
 * @internal
 */
export type Settings = typeof settings.Type

/**
 * The environment file a new installation starts with.
 * @internal
 */
export function initialEnvironment(
  config: Omit<Settings, "project">,
  name = "",
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone
) {
  return [
    "OS_DOMAIN=" + config.domain,
    ...name ? ["OS_NAME=\"" + name + "\""] : [],
    "OS_UPDATE_FEED=" + config.feed,
    "OS_UPDATE_CHANNEL=" + config.channel,
    "OS_UPDATE_MODE=" + config.mode,
    "OS_PORT=" + config.port,
    "OS_VALKEY=" + config.valkey,
    "OS_BACKUP_ZONE=" + zone,
    ""
  ].join("\n")
}

type Values = Readonly<Record<string, string>>

/**
 * Read the installation environment files, optionally replacing the main file's text.
 * @internal
 */
export const readEnvironment = Effect.fnUntraced(function*(root: string, replacement?: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const values: Record<string, string> = {}
  const read = (file: string) =>
    fs.readFileString(path.join(root, file)).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read " + file + ".", file }))
    )
  const input = replacement ?? (yield* read(".env"))

  const load = Effect.fnUntraced(function*(file: string, text: string) {
    const provider = ConfigProvider.fromDotEnvContents(text, { preserveEmptyStrings: true })
    for (const [index, line] of text.split(/\r?\n/).entries()) {
      if (/^\s*(?:#|$)/.test(line)) continue

      const key = /^\s*([A-Z][A-Z0-9_]*)\s*=/.exec(line)?.[1]
      if (!key) {
        return yield* new HostStateInvalid({
          message: file + " line " + (index + 1) + " must contain KEY=value.",
          file
        })
      }
      if (Object.hasOwn(values, key)) {
        return yield* new HostStateInvalid({ message: "Duplicate setting " + key + " in " + file + ".", file })
      }
      if (reserved.includes(key)) {
        return yield* new HostStateInvalid({
          message: key + " is generated by envoyos. Remove it from " + file + ".",
          file
        })
      }
      if (file !== ".env" && key.startsWith("OS_")) {
        return yield* new HostStateInvalid({ message: "Set " + key + " in .env, not " + file + ".", file })
      }

      const value = yield* Config.Redacted(key).parse(provider).pipe(
        Effect.mapError(() => new HostStateInvalid({ message: "Invalid value for " + key + " in " + file + ".", file }))
      )
      if (/[\r\n\0]/.test(Redacted.value(value))) {
        return yield* new HostStateInvalid({ message: key + " in " + file + " must be a single line.", file })
      }
      values[key] = Redacted.value(value)
    }
  })

  yield* load(".env", input)
  const file = "env/infrastructure.env"
  const present = yield* fs.exists(path.join(root, file)).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot read " + file + ".", file }))
  )
  if (present) yield* load(file, yield* read(file))

  return Redacted.make(values)
})

/**
 * Resolve environment values into a host configuration.
 * @internal
 */
export const resolveEnvironment = Effect.fnUntraced(function*(project: string, source: Redacted.Redacted<Values>) {
  const values = Redacted.value(source)
  if (values.OWNER_SETUP_MODE !== undefined && !["browser", "protected"].includes(values.OWNER_SETUP_MODE)) {
    return yield* new HostStateInvalid({ message: "OWNER_SETUP_MODE must be browser or protected.", file: ".env" })
  }
  if (values.OS_ROUTING !== undefined && !["explicit", "wildcard"].includes(values.OS_ROUTING)) {
    return yield* new HostStateInvalid({ message: "OS_ROUTING must be explicit or wildcard.", file: ".env" })
  }
  if (values.OS_VALKEY !== undefined && !["true", "false"].includes(values.OS_VALKEY)) {
    return yield* new HostStateInvalid({ message: "OS_VALKEY must be true or false.", file: ".env" })
  }
  if (values.OS_HEARTBEAT_URL && URL.parse(values.OS_HEARTBEAT_URL)?.protocol !== "https:") {
    return yield* new HostStateInvalid({ message: "OS_HEARTBEAT_URL must be an HTTPS URL.", file: ".env" })
  }

  const config = yield* Schema.decodeUnknownEffect(settings)({
    domain: values.OS_DOMAIN,
    project,
    feed: values.OS_UPDATE_FEED,
    port: Number(values.OS_PORT ?? "8080"),
    channel: values.OS_UPDATE_CHANNEL ?? "stable",
    mode: values.OS_UPDATE_MODE ?? "notify",
    valkey: values.OS_VALKEY === "true"
  }).pipe(Effect.mapError(() =>
    new HostStateInvalid({
      message: "Check OS_DOMAIN, OS_UPDATE_FEED, OS_PORT, OS_UPDATE_CHANNEL and OS_UPDATE_MODE in .env.",
      file: ".env"
    })
  ))

  const provider = ConfigProvider.fromUnknown(values)
  const { limits, pools } = yield* Config.all({
    limits: Config.all(composeSettings),
    pools: Config.all({ core: corePoolLimit, engine: enginePoolLimit })
  }).parse(provider).pipe(
    Effect.mapError((error) =>
      new HostStateInvalid({ message: "Invalid limit in .env: " + error.message, file: ".env" })
    )
  )
  // Portable Compose runs one combined process. Preserve maintenance headroom when owners enlarge its pools.
  const platformConnections = Math.max(24, pools.core + pools.engine + 11)
  const home = values.OS_HOME_SUBDOMAIN?.trim() === "home" ? "home." + config.domain : config.domain

  if (values.OS_HTTPS !== undefined && !["managed", "external"].includes(values.OS_HTTPS)) {
    return yield* new HostStateInvalid({ message: "OS_HTTPS must be managed or external.", file: ".env" })
  }
  const managed = values.OS_HTTPS === "managed"
  const labels = values.OS_HTTPS_APPS ? values.OS_HTTPS_APPS.split(",") : []
  if (config.domain === "workspace.localhost" && (!managed || home !== config.domain || labels.length)) {
    return yield* new HostStateInvalid({
      message: "The private setup hostname requires local HTTPS without app or Home labels.",
      file: ".env"
    })
  }
  if (
    managed && config.domain !== "workspace.localhost" &&
    /\.(localhost|test|local|invalid|internal|example|lan)$/.test(config.domain)
  ) {
    return yield* new HostStateInvalid({
      message: "Managed HTTPS requires a public domain. Use external HTTPS for private domains.",
      file: ".env"
    })
  }
  if (managed && values.OS_ROUTING === "wildcard") {
    return yield* new HostStateInvalid({
      message: "Managed HTTPS requires explicit routes. List app labels in OS_HTTPS_APPS.",
      file: ".env"
    })
  }
  if (labels.length && !managed) {
    return yield* new HostStateInvalid({ message: "OS_HTTPS_APPS requires managed HTTPS.", file: ".env" })
  }
  const hosts = new Set([home, ...["api", "console", "share", "mcp"].map((label) => label + "." + config.domain)])
  for (const label of labels) {
    const host = label + "." + config.domain
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) || host.length > 253 || hosts.has(host)) {
      return yield* new HostStateInvalid({
        message: "Use distinct app labels in OS_HTTPS_APPS, for example tide,notes.",
        file: ".env"
      })
    }
    hosts.add(host)
  }
  const httpsHosts = managed ? [...hosts] : []
  return { config, source, limits, home, platformConnections, httpsHosts }
})

/**
 * Validate environment values and the branding files they name.
 * @internal
 */
export const validateEnvironment = Effect.fnUntraced(function*(source: Redacted.Redacted<Values>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const values = Redacted.value(source)
  const keys = new Set(brandingKeys())
  const assets = new Map<string, string>()
  const destination = ["BACKUP_BUCKET", "BACKUP_ENDPOINT", "BACKUP_ACCESS_KEY_ID", "BACKUP_SECRET_ACCESS_KEY"]
  if (Object.keys(values).some((key) => key.startsWith("RESTORE_OBJECT_"))) {
    return yield* new HostStateInvalid({
      message: "Supply replacement credentials only in the archive restore-files shell.",
      file: ".env"
    })
  }
  if (values.BACKUP_MAX_MB && !/^[1-9][0-9]{0,8}$/.test(values.BACKUP_MAX_MB)) {
    return yield* new HostStateInvalid({
      message: "BACKUP_MAX_MB must be a positive integer below 1000000000.",
      file: ".env"
    })
  }
  if (Object.keys(values).some((key) => key.startsWith("BACKUP_OBJECT_") && values[key])) {
    const url = URL.parse(values.BACKUP_OBJECT_ENDPOINT ?? "")
    if (
      !url || url.protocol !== "https:" || url.origin !== values.BACKUP_OBJECT_ENDPOINT ||
      !values.BACKUP_OBJECT_ACCESS_KEY_ID || !values.BACKUP_OBJECT_SECRET_ACCESS_KEY ||
      !values.BACKUP_OBJECT_BUCKET || values.BACKUP_OBJECT_BUCKET === values.BACKUP_BUCKET ||
      (values.STORAGE_ENDPOINT && values.STORAGE_ENDPOINT !== values.BACKUP_OBJECT_ENDPOINT) ||
      (values.STORAGE_BUCKET && values.STORAGE_BUCKET !== values.BACKUP_OBJECT_BUCKET)
    ) {
      return yield* new HostStateInvalid({
        message: "Supply the storage bucket, HTTPS origin and read-only credentials for object backups.",
        file: ".env"
      })
    }
  }
  if (values.BACKUP_RESERVE_MB && !/^(?:0|[1-9][0-9]{0,8}|1000000000)$/.test(values.BACKUP_RESERVE_MB)) {
    return yield* new HostStateInvalid({
      message: "BACKUP_RESERVE_MB must be an integer from 0 to 1000000000.",
      file: ".env"
    })
  }
  if (values.BACKUP_REGION && !/^[a-z0-9-]{1,32}$/.test(values.BACKUP_REGION)) {
    return yield* new HostStateInvalid({
      message: "BACKUP_REGION must be the provider's region name, for example eu-central-1.",
      file: ".env"
    })
  }
  if (destination.some((key) => values[key])) {
    const url = URL.parse(values.BACKUP_ENDPOINT ?? "")
    if (
      destination.some((key) => !values[key]) || !url || url.protocol !== "https:" ||
      url.origin !== values.BACKUP_ENDPOINT || !/^[a-z0-9.-]+$/.test(values.BACKUP_BUCKET ?? "") ||
      values.BACKUP_BUCKET === values.STORAGE_BUCKET
    ) {
      return yield* new HostStateInvalid({
        message: "Supply an HTTPS origin, separate backup bucket and both backup credentials.",
        file: ".env"
      })
    }
  }

  for (const key of Object.keys(values)) {
    if (key.startsWith("OS_") && !keys.has(key) && !hostKeys.includes(key)) {
      return yield* new HostStateInvalid({ message: "Unknown setting " + key + " in .env.", file: ".env" })
    }
  }

  yield* Effect.fromResult(resolveBranding(values)).pipe(
    Effect.mapError((error) => new HostStateInvalid({ message: error.message, file: ".env" }))
  )

  for (const key of keys) {
    const value = values[key]?.trim()
    if (!/(?:_ICON|_LOGO|_LOGO_DARK|_SEO_IMAGE)$/.test(key) || !value?.startsWith("/branding/")) continue

    const invalid = new HostStateInvalid({
      message: key + " must reference a readable regular file under branding/.",
      file: ".env"
    })
    const file = path.resolve("." + value)
    const root = path.resolve("branding") + path.sep
    const contents = yield* Effect.gen(function*() {
      const valid = file.startsWith(root) && (yield* fs.exists(file)) && (yield* fs.realPath(file)) === file &&
        (yield* fs.stat(file)).type === "File"
      return valid ? yield* fs.readFile(file) : yield* invalid
    }).pipe(Effect.catchTag("PlatformError", () => Effect.fail(invalid)))

    assets.set(value, sha256Hex(contents))
  }

  return Redacted.make({ ...values, OS_ASSET_REVISION: [...assets].map(([path, hash]) => path + ":" + hash).join(",") })
})

/**
 * Split environment values into the server and edge environments.
 * @internal
 */
export function composeEnvironment(source: Redacted.Redacted<Values>) {
  const keys = new Set(brandingKeys())
  keys.add("OS_ASSET_REVISION")
  const server = []
  const edge = []
  const backup = []
  const storage = Redacted.value(source)
  const region = storage.STORAGE_REGION ?? "us-east-1"
  const endpoint = storage.STORAGE_ENDPOINT ??
    (storage.STORAGE_PROVIDER === "s3" ? "https://s3." + region + ".amazonaws.com" : "")
  const bucket = storage.STORAGE_BUCKET
  if (endpoint && bucket) {
    const url = URL.parse(endpoint)
    if (url && url.protocol === "https:" && url.origin === endpoint && /^[a-z0-9.-]+$/.test(bucket)) {
      if (storage.STORAGE_PROVIDER === "s3" && !bucket.includes(".")) url.hostname = bucket + "." + url.hostname
      edge.push("SHARE_STORAGE_ORIGIN=" + url.origin + "\n")
    }
  }
  for (const [key, value] of Object.entries(Redacted.value(source))) {
    if (hostKeys.includes(key)) continue
    const line = key + "=" + value + "\n"
    if (key === "STORAGE_BUCKET" || key === "STORAGE_ENDPOINT") backup.push(line)
    if (
      [
        "BACKUP_OBJECT_BUCKET",
        "BACKUP_OBJECT_ENDPOINT",
        "BACKUP_OBJECT_REGION",
        "BACKUP_OBJECT_ACCESS_KEY_ID",
        "BACKUP_OBJECT_SECRET_ACCESS_KEY",
        "BACKUP_MAX_MB",
        "BACKUP_RESERVE_MB",
        "BACKUP_REGION",
        "BACKUP_BUCKET",
        "BACKUP_ENDPOINT",
        "BACKUP_ACCESS_KEY_ID",
        "BACKUP_SECRET_ACCESS_KEY"
      ]
        .includes(key)
    ) {
      backup.push(line)
      continue
    }
    server.push(line)
    if (keys.has(key)) edge.push(line)
  }
  return { server: Redacted.make(server.join("")), edge: edge.join(""), backup: Redacted.make(backup.join("")) }
}
