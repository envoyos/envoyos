/**
 * Probe candidates on the server with its network policy. Never accept URLs from Console.
 * @stability unstable
 * @since 0.0.1
 */
import { opaqueToken, secretHex } from "@envoyos/crypto/Random"
import {
  type ConfigurationPlan,
  configurationPlan,
  type ConfigurationRequest,
  type ProviderChange,
  type ProviderRequest,
  runtimeDefaults
} from "@envoyos/protocol/HostProviders"
import { dataset, domain } from "@envoyos/telemetry/TelemetryConfig"
import { Clock, Config, ConfigProvider, Context, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { probeAxiom } from "./AxiomProbe.ts"
import { checkDestination } from "./ObjectDestination.ts"
import { ProviderCheckError } from "./ProviderCheckError.ts"
import { defaults, encryptOverlay, keys, readOverlay, type snapshot } from "./ProviderOverlay.ts"
import { canDetachStorage } from "./StorageGuard.ts"

const secret = (pattern: RegExp) =>
  Schema.RedactedFromValue(Schema.String.check(Schema.isPattern(pattern)), { disallowEncode: true })
const token = secret(/^\S{1,4096}$/)
const telegram = Schema.Struct({ token: secret(/^\d+:[a-zA-Z0-9_-]+$/) })
const axiom = Schema.Struct({
  region: domain,
  logs: dataset,
  traces: dataset,
  metrics: dataset,
  read: token,
  ingest: token
})
const strict = { onExcessProperty: "error" } as const

const decodeFields = <S extends Schema.Top>(schema: S, input: unknown) =>
  Schema.decodeUnknownEffect(schema, strict)(input).pipe(
    Effect.mapError(() => new ProviderCheckError({ reason: "Invalid" }))
  )

const check = Effect.fnUntraced(function*(request: HttpClientRequest.HttpClientRequest) {
  const client = yield* HttpClient.HttpClient
  // A redirect could carry the token to a host the destination checks never saw.
  const response = yield* client.execute(request).pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
    Effect.mapError(() => new ProviderCheckError({ reason: "Unreachable" }))
  )
  if (response.status < 200 || response.status >= 300) return yield* new ProviderCheckError({ reason: "Rejected" })

  const body = yield* response.text.pipe(Effect.mapError(() => new ProviderCheckError({ reason: "Unreachable" })))
  if (!body) return {}

  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))(body).pipe(
    Effect.mapError(() => new ProviderCheckError({ reason: "Rejected" }))
  )
})

const probe = Effect.fnUntraced(function*(request: typeof ProviderRequest.Type) {
  switch (request.provider) {
    case "telegram": {
      const { token } = yield* decodeFields(telegram, request.fields)
      const result = yield* check(
        HttpClientRequest.get("https://api.telegram.org/bot" + Redacted.value(token) + "/getMe")
      )
      const { result: { username } } = yield* Schema.decodeUnknownEffect(Schema.Struct({
        ok: Schema.Literal(true),
        result: Schema.Struct({ is_bot: Schema.Literal(true), username: Schema.NonEmptyString })
      }))(result).pipe(Effect.mapError(() => new ProviderCheckError({ reason: "Rejected" })))
      return {
        TELEGRAM_BOT_TOKEN: Redacted.value(token),
        TELEGRAM_BOT_USERNAME: username,
        TELEGRAM_WEBHOOK_SECRET: opaqueToken()
      }
    }
    case "axiom": {
      const { region, read, ingest, metrics, logs, traces } = yield* decodeFields(axiom, request.fields)
      const endpoint = "https://" + region
      yield* probeAxiom(check, endpoint, read, ingest, logs, traces, metrics)
      return {
        AXIOM_DOMAIN: region,
        AXIOM_LOGS: logs,
        AXIOM_TRACES: traces,
        AXIOM_METRICS: metrics,
        AXIOM_READ_TOKEN: Redacted.value(read),
        AXIOM_DIRECT_TOKEN: Redacted.value(ingest),
        TELEMETRY_ENDPOINT: endpoint,
        TELEMETRY_PROVIDER: "axiom"
      }
    }
  }
})

const value = (name: string) => Config.String(name).pipe(Config.withDefault(""))

/**
 * Tests one provider edit with its real provider and returns the overlay it would produce. Writes nothing.
 * @internal
 */
export const prepareProvider = Effect.fnUntraced(
  function*(request: typeof ProviderRequest.Type, current: typeof snapshot.Type) {
    const { provider, revision, mode } = request
    if (revision !== current.status.revision) return yield* new ProviderCheckError({ reason: "Stale" })
    const status: { -readonly [K in keyof typeof current.status]: typeof current.status[K] } = {
      ...current.status,
      revision: revision + 1,
      [provider]: mode === "disable" ? "disabled" : mode === "environment" ? "environment" : "managed"
    }
    const fields = { ...current.fields }
    let { origin, bucket } = current
    for (const key of keys[provider]) {
      if (mode === "environment") delete fields[key]
      else fields[key] = ""
    }
    if (provider === "backup" && mode === "environment") return yield* new ProviderCheckError({ reason: "Conflict" })
    if (provider === "backup" && mode === "disable") delete status.archive
    if (provider === "r2") {
      if (mode === "disable" || mode === "environment") {
        origin = ""
        bucket = ""
        delete status.files
      }
      const storage = yield* value("STORAGE_PROVIDER")
      if (
        (storage && (mode === "disable" || (storage !== "r2" && storage !== "s3"))) || (yield* value("STORAGE_FILE")) ||
        (yield* value("S3_SECRET"))
      ) {
        return yield* new ProviderCheckError({ reason: "Conflict" })
      }
    }
    if (provider === "axiom" && mode !== "environment") {
      if (mode === "disable") fields.TELEMETRY_PROVIDER = "local"
      // Error ingestion has a separate token and must retain its deployment region.
      if ((yield* value("ERROR_PROVIDER")) === "axiom") {
        if (mode === "disable") delete fields.AXIOM_DOMAIN
        else if (request.fields.region !== (yield* value("AXIOM_DOMAIN"))) {
          return yield* new ProviderCheckError({ reason: "Conflict" })
        }
      }
    }
    if (mode === "apply" || mode === "test") {
      const inputs = { ...request.fields }
      const retained: Record<string, string> = {
        token: "TELEGRAM_BOT_TOKEN",
        access: provider === "backup" ? "ARCHIVE_ACCESS_KEY_ID" : "STORAGE_ACCESS_KEY_ID",
        secret: provider === "backup" ? "ARCHIVE_SECRET_ACCESS_KEY" : "STORAGE_SECRET_ACCESS_KEY",
        read: "AXIOM_READ_TOKEN",
        ingest: "AXIOM_DIRECT_TOKEN"
      }
      for (const field of request.keep ?? []) {
        if (!Object.hasOwn(retained, field) || !current.fields[retained[field]]) {
          return yield* new ProviderCheckError({ reason: "Invalid" })
        }
        inputs[field] = current.fields[retained[field]]
      }
      if (provider === "r2" || provider === "backup") {
        const checked = yield* checkDestination({ ...request, fields: inputs }, current)
        Object.assign(fields, checked.fields)
        Object.assign(status, checked.status)
        if (provider === "r2" && status.files) {
          origin = status.files.endpoint
          bucket = status.files.bucket
        }
      } else {
        const probed = yield* probe({ ...request, fields: inputs }).pipe(
          Effect.timeout("20 seconds"),
          Effect.catchTag("TimeoutError", () => new ProviderCheckError({ reason: "Unreachable" }))
        )
        Object.assign(fields, probed)
      }
    } else if (Object.keys(request.fields).length) return yield* new ProviderCheckError({ reason: "Invalid" })
    return { fields, bucket, origin, status }
  }
)

/**
 * The settings the container was started with. The running server reads its configuration through the overlay, so a
 * test that compares both must not see the overlay's values as the deployment's.
 * @internal
 */
export const DeploymentEnvironment = Context.Reference<ConfigProvider.ConfigProvider>(
  "@envoyos/server/config/DeploymentEnvironment",
  { defaultValue: () => ConfigProvider.fromEnv() }
)

/**
 * Tests one provider change inside the running server and returns the settings it would produce. Saves nothing.
 * @internal
 */
export const testChange = Effect.fnUntraced(function*(change: typeof ProviderChange.Type) {
  const environment = yield* DeploymentEnvironment

  return yield* Effect.gen(function*() {
    const { previous: _previous, ...current } = Redacted.value(yield* readOverlay)
    const request = { ...change, action: "provider", mode: "apply", revision: current.status.revision } as const
    if (!configurationPlan(current.status, request)) return yield* new ProviderCheckError({ reason: "Invalid" })

    return yield* prepareProvider(request, current)
  }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, environment))
})

/**
 * Lets pending file moves settle before file storage leaves its current bucket.
 * @internal
 */
export const guardStorage = Effect.fnUntraced(function*(current: typeof snapshot.Type, next: typeof snapshot.Type) {
  if (
    current.status.r2 === "managed" && (next.origin !== current.origin || next.bucket !== current.bucket)
  ) yield* canDetachStorage
})

/**
 * Seals `next` as the revision after `current`, records it in the history and keeps `current` for a rollback.
 * `changed` names the providers whose credentials got a new date.
 * @internal
 */
export const sealRevision = Effect.fnUntraced(function*(
  current: typeof snapshot.Type,
  next: typeof snapshot.Type,
  plan: typeof ConfigurationPlan.Type,
  changed: ReadonlyArray<typeof ProviderRequest.Type["provider"]>,
  operation: string
) {
  const at = yield* Clock.currentTimeMillis
  const credentials = { ...next.status.credentials ?? (yield* defaults).credentials }
  for (const provider of changed) {
    const configured = next.status[provider] === "environment" ?
      (yield* defaults).credentials[provider].configured :
      next.status[provider] === "managed"
    credentials[provider] = { configured, changedAt: at }
  }

  const status = {
    ...next.status,
    revision: current.status.revision + 1,
    credentials,
    runtime: next.status.runtime ?? runtimeDefaults,
    history: [{ ...plan, at, operation }, ...current.status.history ?? []].slice(0, 30)
  }

  return yield* encryptOverlay({
    ...next,
    status,
    previous: { ...current, status: { ...current.status, history: [] } }
  })
})

/**
 * Applies a reviewed provider, services, runtime or rollback edit and seals the next overlay revision.
 * @internal
 */
export const changeProvider = Effect.fnUntraced(function*(request: typeof ConfigurationRequest.Type) {
  const { previous, ...current } = Redacted.value(yield* readOverlay)
  const { edit, operation } = request
  if (edit.revision !== current.status.revision) return yield* new ProviderCheckError({ reason: "Stale" })

  const plan = configurationPlan(current.status, edit)
  if (
    !plan || edit.action === "reconcile" || edit.action === "batch" || (plan.restart && !request.approveRestart)
  ) {
    return yield* new ProviderCheckError({ reason: "Invalid" })
  }

  const fields = { ...current.fields }
  if (edit.action === "services") {
    if (edit.settings.cache === "managed") fields.VALKEY_PASSWORD ??= secretHex()
    else delete fields.VALKEY_PASSWORD
  }
  const next = edit.action === "rollback" ? previous : edit.action === "services" ?
    { ...current, status: { ...current.status, services: edit.settings }, fields } :
    edit.action === "provider" ?
    yield* prepareProvider(edit, current) :
    { ...current, status: { ...current.status, runtime: edit.settings } }

  if (!next) return yield* new ProviderCheckError({ reason: "Invalid" })
  // Rolling back a batch restores every provider at once, so its plan names none.
  if (plan.provider === "r2" || (edit.action === "rollback" && plan.edge)) yield* guardStorage(current, next)

  return yield* sealRevision(current, next, plan, plan.provider ? [plan.provider] : [], operation)
})
