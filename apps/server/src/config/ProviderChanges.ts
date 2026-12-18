/**
 * Probe candidates on the server with its network policy. Never accept URLs from Console.
 * @stability unstable
 * @since 0.0.1
 */
import { opaqueToken, secretHex } from "@envoyos/crypto/Random"
import {
  configurationPlan,
  type ConfigurationRequest,
  type ProviderRequest,
  runtimeDefaults
} from "@envoyos/protocol/HostProviders"
import { dataset, domain } from "@envoyos/telemetry/operations/Axiom"
import { Clock, Config, Effect, Redacted, Schema } from "effect"

import { probeAxiom } from "./AxiomProbe.ts"
import { checkDestination } from "./ObjectDestination.ts"
import { defaults, encryptOverlay, keys, readOverlay, type snapshot } from "./ProviderOverlay.ts"
import { canDetachStorage } from "./StorageGuard.ts"

const invalid = Effect.fail("Provider check failed.")
const token = Schema.String.check(Schema.isPattern(/^\S{1,4096}$/))
const telegram = Schema.Struct({ token: Schema.String.check(Schema.isPattern(/^\d+:[a-zA-Z0-9_-]+$/)) })
const axiom = Schema.Struct({
  region: domain,
  logs: dataset,
  traces: dataset,
  metrics: dataset,
  read: token,
  ingest: token
})
const strict = { onExcessProperty: "error" } as const
const check = (url: string, init: RequestInit) => Effect.tryPromise(async (signal) => {
  const result = await fetch(url, { ...init, redirect: "error", signal })
  if (!result.ok) throw new Error("Provider unavailable")
  const body = await result.text()
  return body ? JSON.parse(body) as unknown : {}
})

const probe = Effect.fnUntraced(function*(request: typeof ProviderRequest.Type) {
  switch (request.provider) {
    case "telegram": {
      const { token } = yield* Schema.decodeUnknownEffect(telegram, strict)(request.fields)
      const result = yield* check("https://api.telegram.org/bot" + token + "/getMe", {})
      const { result: { username } } = yield* Schema.decodeUnknownEffect(Schema.Struct({
        ok: Schema.Literal(true),
        result: Schema.Struct({ is_bot: Schema.Literal(true), username: Schema.NonEmptyString })
      }))(result)
      return { TELEGRAM_BOT_TOKEN: token, TELEGRAM_BOT_USERNAME: username, TELEGRAM_WEBHOOK_SECRET: opaqueToken() }
    }
    case "axiom": {
      const { region, read, ingest, metrics, logs, traces } = yield* Schema.decodeUnknownEffect(axiom, strict)(
        request.fields
      )
      const endpoint = "https://" + region
      yield* probeAxiom(check, endpoint, read, ingest, logs, traces, metrics)
      return {
        AXIOM_DOMAIN: region,
        AXIOM_LOGS: logs,
        AXIOM_TRACES: traces,
        AXIOM_METRICS: metrics,
        AXIOM_READ_TOKEN: read,
        AXIOM_DIRECT_TOKEN: ingest,
        TELEMETRY_ENDPOINT: endpoint,
        TELEMETRY_PROVIDER: "axiom"
      }
    }
  }
})

const value = (name: string) => Config.String(name).pipe(Config.withDefault(""))

const prepareProvider = Effect.fnUntraced(
  function*(request: typeof ProviderRequest.Type, current: typeof snapshot.Type) {
    const { provider, revision, mode } = request
    if (revision !== current.status.revision) return yield* invalid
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
    if (provider === "backup" && mode === "environment") return yield* invalid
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
        return yield* invalid
      }
    }
    if (provider === "axiom" && mode !== "environment") {
      if (mode === "disable") fields.TELEMETRY_PROVIDER = "local"
      if ((yield* value("TELEMETRY_PROVIDER")) === "grafana") return yield* invalid
      // Error ingestion has a separate token and must retain its deployment region.
      if ((yield* value("ERROR_PROVIDER")) === "axiom") {
        if (mode === "disable") delete fields.AXIOM_DOMAIN
        else if (request.fields.region !== (yield* value("AXIOM_DOMAIN"))) return yield* invalid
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
        if (!Object.hasOwn(retained, field) || !current.fields[retained[field]]) return yield* invalid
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
        Object.assign(fields, yield* probe({ ...request, fields: inputs }).pipe(Effect.timeout("20 seconds")))
      }
    } else if (Object.keys(request.fields).length) return yield* invalid
    return { fields, bucket, origin, status }
  },
  Effect.mapError(() => "Provider check failed.")
)

/** @internal */
export const changeProvider = Effect.fnUntraced(function*(request: typeof ConfigurationRequest.Type) {
  const { previous, ...current } = Redacted.value(yield* readOverlay)
  const { edit, operation } = request
  const plan = configurationPlan(current.status, edit)

  if (!plan || edit.action === "reconcile" || (plan.restart && !request.approveRestart)) return yield* invalid

  const at = yield* Clock.currentTimeMillis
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

  if (!next) return yield* invalid
  if (
    plan.provider === "r2" && current.status.r2 === "managed" &&
    (next.origin !== current.origin || next.bucket !== current.bucket)
  ) {
    yield* canDetachStorage
  }

  const credentials = { ...next.status.credentials ?? (yield* defaults).credentials }
  if (plan.provider) {
    const provider = plan.provider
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
}, Effect.mapError(() => "Provider check failed."))
