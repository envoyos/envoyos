/**
 * Probe candidates on the server with its network policy. Never accept URLs from Console.
 * @stability unstable
 * @since 0.0.1
 */
import { opaqueToken } from "@envoyos/crypto/Random"
import {
  configurationPlan,
  type ConfigurationRequest,
  type ProviderRequest,
  runtimeDefaults
} from "@envoyos/protocol/HostProviders"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { dataset, domain } from "@envoyos/telemetry/operations/Axiom"
import { Clock, Config, ConfigProvider, Effect, Layer, Redacted, Schema } from "effect"

import { defaults, encryptOverlay, keys, readOverlay, type snapshot } from "./ProviderOverlay.ts"

const invalid = Effect.fail("Provider check failed.")
const token = Schema.String.check(Schema.isPattern(/^\S{1,4096}$/))
const telegram = Schema.Struct({ token: Schema.String.check(Schema.isPattern(/^\d+:[a-zA-Z0-9_-]+$/)) })
const r2 = Schema.Struct({
  account: Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/)),
  bucket: Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)),
  access: token,
  secret: token
})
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
    case "r2": {
      const { account, bucket, access, secret } = yield* Schema.decodeUnknownEffect(r2, strict)(request.fields)
      const endpoint = "https://" + account + ".r2.cloudflarestorage.com"
      const fields = {
        STORAGE_PROVIDER: "r2",
        STORAGE_BUCKET: bucket,
        STORAGE_ENDPOINT: endpoint,
        STORAGE_ACCESS_KEY_ID: access,
        STORAGE_SECRET_ACCESS_KEY: secret
      }
      yield* Effect.gen(function*() {
        const storage = yield* StorageProvider
        yield* storage.list("primary", "envoyos-probe/")
      }).pipe(
        Effect.provide(
          StorageProvider.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord(fields))))
        )
      )
      return fields
    }
    case "axiom": {
      const { region, read, ingest, metrics, logs, traces } = yield* Schema.decodeUnknownEffect(axiom, strict)(
        request.fields
      )
      const endpoint = "https://" + region
      const now = yield* Clock.currentTimeMillis
      for (const name of [logs, traces]) {
        const result = yield* check(endpoint + "/v1/query/_apl?format=tabular", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + read },
          body: JSON.stringify({
            apl: "['" + name + "'] | take 1",
            startTime: new Date(now - 60000).toISOString(),
            endTime: new Date(now).toISOString()
          })
        })
        if (
          !Schema.is(
            Schema.Struct({
              tables: Schema.NonEmptyArray(
                Schema.Struct({ fields: Schema.Array(Schema.Unknown), columns: Schema.Array(Schema.Unknown) })
              )
            })
          )(result)
        ) return yield* invalid
      }
      for (
        const [signal, name, resource] of [
          ["logs", logs, "resourceLogs"],
          ["traces", traces, "resourceSpans"],
          ["metrics", metrics, "resourceMetrics"]
        ] as const
      ) {
        yield* check(endpoint + "/v1/" + signal, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + ingest,
            [signal === "metrics" ? "x-axiom-metrics-dataset" : "x-axiom-dataset"]: name
          },
          body: JSON.stringify({ [resource]: [] })
        })
      }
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
    const status = {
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
    if (provider === "r2" && mode !== "environment") {
      const storage = yield* value("STORAGE_PROVIDER")
      if ((storage && storage !== "r2") || (yield* value("STORAGE_FILE")) || (yield* value("S3_SECRET"))) {
        return yield* invalid
      }
    }
    if (provider === "axiom" && mode !== "environment") {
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
        access: "STORAGE_ACCESS_KEY_ID",
        secret: "STORAGE_SECRET_ACCESS_KEY",
        read: "AXIOM_READ_TOKEN",
        ingest: "AXIOM_DIRECT_TOKEN"
      }
      for (const field of request.keep ?? []) {
        if (!Object.hasOwn(retained, field) || !current.fields[retained[field]]) return yield* invalid
        inputs[field] = current.fields[retained[field]]
      }
      if (provider === "r2") {
        const proposed = yield* Schema.decodeUnknownEffect(r2, strict)(inputs)
        const inherited = yield* value("STORAGE_PROVIDER")
        const target = "https://" + proposed.account + ".r2.cloudflarestorage.com"
        if (
          (inherited &&
            ((yield* value("STORAGE_ENDPOINT")) !== target ||
              (yield* value("STORAGE_BUCKET")) !== proposed.bucket)) ||
          (origin && (origin !== target || bucket !== proposed.bucket)) ||
          proposed.bucket === (yield* value("BACKUP_BUCKET"))
        ) return yield* invalid
        origin = target
        bucket = proposed.bucket
      }
      Object.assign(fields, yield* probe({ ...request, fields: inputs }).pipe(Effect.timeout("20 seconds")))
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
  const next = edit.action === "rollback" ? previous : edit.action === "provider" ?
    yield* prepareProvider(edit, current) :
    { ...current, status: { ...current.status, runtime: edit.settings } }

  if (!next) return yield* invalid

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
