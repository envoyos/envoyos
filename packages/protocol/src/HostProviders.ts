/**
 * Only typed changes cross the installation boundary. Plans and receipts carry no input values for credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const mode = Schema.Literals(["environment", "managed", "disabled"])
const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const id = Uuid
const provider = Schema.Literals(["r2", "backup", "telegram", "axiom"])
const fields = Schema.Record(Schema.String, Schema.String.check(Schema.isMaxLength(4096)))
const rpm = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000000 }))

/**
 * The installation settings the host applies: `r2` is file storage in Cloudflare R2 or Amazon S3, and `backup` the
 * off-site copy of the backups.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const InstallationProvider = provider

/**
 * Per-process diagnostics and private cache preferences.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ServiceSettings = Schema.Struct({
  cache: mode,
  historySize: Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 50000 })),
  exportPerMinute: rpm
})

/**
 * Keep history in memory and use the deployment cache until explicitly changed.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const serviceDefaults: typeof ServiceSettings.Type = {
  cache: "environment",
  historySize: 2048,
  exportPerMinute: 60000
}

/**
 * Bounded installation limits.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const RuntimeSettings = Schema.Struct({
  refreshSeconds: Schema.Int.check(Schema.isBetween({ minimum: 30, maximum: 300 })),
  webhooks: rpm,
  mcp: rpm,
  installed: rpm
})

/**
 * Default limits when the installation supplies none.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const runtimeDefaults: typeof RuntimeSettings.Type = {
  refreshSeconds: 60,
  webhooks: 120,
  mcp: 120,
  installed: 1200
}

/**
 * Safe change summary for owner review.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ConfigurationPlan = Schema.Struct({
  revision,
  changes: Schema.Array(Schema.String),
  restart: Schema.Boolean,
  edge: Schema.Boolean,
  provider: Schema.NullOr(provider)
})

/**
 * Public destination coordinates. Browser uploads to S3 use the bucket host.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const StorageOrigin = Schema.String.check(Schema.isPattern(
  /^(?:https:\/\/(?:[a-f0-9]{32}\.r2\.cloudflarestorage\.com|[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.s3\.[a-z]{2}(?:-[a-z]+){1,3}-[1-9]\.amazonaws\.com))?$/
))

const destination = Schema.Struct({
  bucket: Schema.String,
  endpoint: Schema.String,
  region: Schema.String,
  prefix: Schema.Literals(["primary/", "recovery/"]),
  retentionDays: Schema.optionalKey(Schema.Int)
})

const credential = Schema.Struct({ configured: Schema.Boolean, changedAt: Schema.Int })

/**
 * Applied installation settings visible to the owner.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const HostProviders = Schema.Struct({
  revision,
  r2: mode,
  backup: Schema.optionalKey(mode),
  files: Schema.optionalKey(destination),
  archive: Schema.optionalKey(destination),
  telegram: mode,
  axiom: mode,
  runtime: Schema.optionalKey(RuntimeSettings),
  services: Schema.optionalKey(ServiceSettings),
  credentials: Schema.optionalKey(
    Schema.Struct({ r2: credential, backup: Schema.optionalKey(credential), telegram: credential, axiom: credential })
  ),
  history: Schema.optionalKey(
    Schema.Array(Schema.Struct({ ...ConfigurationPlan.fields, operation: id, at: Schema.Int }))
  ),
  drift: Schema.optionalKey(Schema.Boolean)
})

/**
 * Write-only credentials and names of secrets to retain.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ProviderRequest = Schema.Struct({
  action: Schema.Literal("provider"),
  provider,
  mode: Schema.Literals(["test", "apply", "disable", "environment"]),
  revision,
  fields,
  keep: Schema.optionalKey(Schema.Array(Schema.String))
})

/**
 * One provider in a batch. `fields` and `keep` mean what they mean in `ProviderRequest` with the mode `apply`.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ProviderChange = Schema.Struct({
  provider,
  fields,
  keep: Schema.optionalKey(Schema.Array(Schema.String))
})

/**
 * Applies up to four providers with one server restart. The host tests each provider on its own. A provider that
 * fails keeps its current setting, and the others are saved. The receipt lists one `ProviderResult` per provider.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ProviderBatch = Schema.Struct({
  action: Schema.Literal("batch"),
  revision,
  changes: Schema.Array(ProviderChange).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(4),
    Schema.makeFilter((changes) => new Set(changes.map((change) => change.provider)).size === changes.length)
  )
})

/**
 * What a batch did with one provider. `message` is one sentence for the owner that says what failed and what to do
 * next, and it never quotes a credential. `reason` is set for a failure:
 *
 * - `Invalid`: a field is missing or malformed.
 * - `Bucket`: the bucket is already used for the other purpose, or a different bucket is in use.
 * - `Conflict`: the deployment environment or stored files prevent the change.
 * - `Unreachable`: the provider did not answer in time.
 * - `Rejected`: the provider refused the credentials or the test operation.
 * - `Route`: the public API address the bot needs does not answer over HTTPS.
 * - `Restart`: the server did not come back with the new settings, so the previous ones were restored.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ProviderResult = Schema.Struct({
  provider,
  status: Schema.Literals(["applied", "failed"]),
  reason: Schema.optionalKey(
    Schema.Literals(["Invalid", "Bucket", "Conflict", "Unreachable", "Rejected", "Route", "Restart"])
  ),
  message: Schema.String
})

/**
 * One change to a specific revision.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ConfigurationEdit = Schema.Union([
  ProviderRequest,
  ProviderBatch,
  Schema.Struct({ action: Schema.Literal("services"), revision, settings: ServiceSettings }),
  Schema.Struct({ action: Schema.Literal("runtime"), revision, settings: RuntimeSettings }),
  Schema.Struct({ action: Schema.Literal("reconcile"), revision }),
  Schema.Struct({ action: Schema.Literal("rollback"), revision })
])

/**
 * An approved change with a stable operation identifier.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ConfigurationRequest = Schema.Struct({
  action: Schema.Literal("configuration"),
  operation: id,
  approveRestart: Schema.Boolean,
  edit: ConfigurationEdit
})

/**
 * Secret input names for each managed provider.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const providerSecrets = {
  r2: ["access", "secret"],
  backup: ["access", "secret"],
  telegram: ["token"],
  axiom: ["read", "ingest"]
}

const publicFields = {
  r2: ["bucket"],
  backup: ["bucket", "retentionDays"],
  telegram: [],
  axiom: ["region", "metrics", "logs", "traces"]
}

/**
 * Display names of the providers, used in plans and batch results.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const providerLabels = {
  r2: "File storage",
  backup: "Backup destination",
  telegram: "Telegram",
  axiom: "Axiom"
}

/**
 * Display names for the host settings form.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const runtimeLabels = {
  refreshSeconds: "Host refresh interval (seconds)",
  webhooks: "Webhook requests per minute",
  mcp: "MCP requests per minute",
  installed: "Installed app requests per minute"
}

/**
 * Ordered settings keys for review.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const runtimeKeys = Object.keys(runtimeLabels) as Array<keyof typeof runtimeLabels>

/**
 * Reject stale or invalid edits and describe a change without exposing credentials.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export function configurationPlan(
  current: typeof HostProviders.Type,
  edit: typeof ConfigurationEdit.Type
): typeof ConfigurationPlan.Type | undefined {
  if (edit.revision !== current.revision) return
  if (edit.action === "reconcile") {
    if (!current.drift || !current.revision) return
    return {
      revision: current.revision,
      restart: true,
      edge: true,
      provider: null,
      changes: ["Discard external changes and restore the last verified settings"]
    }
  }
  if (current.drift) return
  const revision = current.revision + 1
  if (edit.action === "rollback") {
    const last = current.history?.[0]
    if (!last || last.revision !== current.revision) return
    return {
      revision,
      restart: last.restart,
      edge: last.edge,
      provider: last.provider,
      changes: ["Restore revision " + (current.revision - 1)]
    }
  }
  if (edit.action === "services") {
    const before = current.services ?? serviceDefaults
    const { cache, historySize, exportPerMinute } = edit.settings
    const changes: Array<string> = []
    if (cache !== before.cache) {
      if (before.cache === "managed") changes.push("Remove private Valkey and discard cached reads")
      changes.push(
        {
          managed: "Start private Valkey with a 128 MB memory limit",
          disabled: "Use in-process caching",
          environment: "Restore the deployment cache"
        }[cache]
      )
    }
    if (historySize !== before.historySize) {
      changes.push("Local records per signal from " + before.historySize + " to " + historySize)
    }
    if (exportPerMinute !== before.exportPerMinute) {
      changes.push("Exports per minute from " + before.exportPerMinute + " to " + exportPerMinute)
    }
    if (!changes.length) return
    return { revision, restart: true, edge: false, provider: null, changes }
  }
  if (edit.action === "runtime") {
    const before = current.runtime ?? runtimeDefaults
    const changed = runtimeKeys.filter((key) => before[key] !== edit.settings[key])
    if (!changed.length) return
    return {
      revision,
      restart: changed.some((key) => key !== "refreshSeconds"),
      edge: false,
      provider: null,
      changes: changed.map((key) => runtimeLabels[key] + " from " + before[key] + " to " + edit.settings[key])
    }
  }
  if (edit.action === "batch") {
    const plans = edit.changes.map((change) =>
      configurationPlan(current, { ...change, action: "provider", mode: "apply", revision: edit.revision })
    )
    const valid = plans.filter((plan) => plan !== undefined)
    if (!valid.length || valid.length !== plans.length) return
    return {
      revision,
      restart: true,
      edge: valid.some((plan) => plan.edge),
      provider: null,
      changes: valid.flatMap((plan) => plan.changes)
    }
  }
  const { provider, mode, fields, keep = [] } = edit
  if (provider === "backup" && mode === "environment") return
  const secrets: ReadonlyArray<string> = providerSecrets[provider]
  const expected = [...publicFields[provider], ...secrets]
  if (provider === "r2" || provider === "backup") {
    expected.push(Object.hasOwn(fields, "region") ? "region" : "account")
  }
  const replace = mode === "apply" || mode === "test"
  if (replace) {
    if (
      keep.some((key) => !secrets.includes(key) || Object.hasOwn(fields, key)) ||
      (keep.length && current[provider] !== "managed") ||
      Object.keys(fields).some((key) => !expected.includes(key)) ||
      expected.some((key) => !keep.includes(key) && (!Object.hasOwn(fields, key) || !fields[key]?.trim()))
    ) return
  } else if (keep.length || Object.keys(fields).length) return
  const label = providerLabels[provider]
  // Telegram and Axiom are names. The other two are plain words, which stay lower case inside a sentence.
  const name = provider === "r2" || provider === "backup" ? label.toLowerCase() : label
  const description = {
    test: "Test " + name,
    apply: "Save " + name,
    disable: "Turn off " + name,
    environment: "Use the server’s own settings for " + name
  }[mode]
  return {
    revision: mode === "test" ? current.revision : revision,
    restart: mode !== "test",
    edge: provider === "r2" && mode !== "test",
    provider,
    changes: [
      description,
      ...keep.map((key) => "Keep the saved " + key + " key")
    ]
  }
}

/**
 * Authenticated envelope with the public storage origin needed by the edge.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ProviderFile = Schema.Struct({
  status: HostProviders,
  encrypted: Schema.NonEmptyString,
  archiveEnvelope: Schema.optionalKey(Schema.NonEmptyString),
  cacheFingerprint: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))),
  key: Schema.NonEmptyString,
  storageFingerprint: Schema.String.check(Schema.isPattern(/^(?:[a-f0-9]{64})?$/)),
  storageOrigin: StorageOrigin
})

/**
 * What the server answers to a batch: one result per submitted provider, and the sealed settings to store. `file` is
 * null when every provider failed.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const BatchOutcome = Schema.Struct({
  results: Schema.Array(ProviderResult),
  file: Schema.NullOr(ProviderFile)
})
