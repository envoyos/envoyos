/**
 * Only typed changes cross the installation boundary. Plans and receipts carry no input values for credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const mode = Schema.Literals(["environment", "managed", "disabled"])
const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const id = Schema.String.check(Schema.isUUID())
const provider = Schema.Literals(["r2", "telegram", "axiom"])
const rpm = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000000 }))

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
  telegram: mode,
  axiom: mode,
  runtime: Schema.optionalKey(RuntimeSettings),
  credentials: Schema.optionalKey(Schema.Struct({ r2: credential, telegram: credential, axiom: credential })),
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
  fields: Schema.Record(Schema.String, Schema.String.check(Schema.isMaxLength(4096))),
  keep: Schema.optionalKey(Schema.Array(Schema.String))
})

/**
 * One change to a specific revision.
 * @category contracts
 * @stability unstable
 * @since 0.0.1
 */
export const ConfigurationEdit = Schema.Union([
  ProviderRequest,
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
export const providerSecrets = { r2: ["access", "secret"], telegram: ["token"], axiom: ["read", "ingest"] }

const publicFields = { r2: ["account", "bucket"], telegram: [], axiom: ["region", "metrics", "logs", "traces"] }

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
  if (edit.action === "runtime") {
    const before = current.runtime ?? runtimeDefaults
    const changed = runtimeKeys.filter((key) => before[key] !== edit.settings[key])
    if (!changed.length) return
    return {
      revision,
      restart: changed.some((key) => key !== "refreshSeconds"),
      edge: false,
      provider: null,
      changes: changed.map((key) => runtimeLabels[key] + " · " + before[key] + " → " + edit.settings[key])
    }
  }
  const { provider, mode, fields, keep = [] } = edit
  const secrets: ReadonlyArray<string> = providerSecrets[provider]
  const expected = [...publicFields[provider], ...secrets]
  const replace = mode === "apply" || mode === "test"
  if (replace) {
    if (
      keep.some((key) => !secrets.includes(key) || Object.hasOwn(fields, key)) ||
      (keep.length && current[provider] !== "managed") ||
      Object.keys(fields).some((key) => !expected.includes(key)) ||
      expected.some((key) => !keep.includes(key) && (!Object.hasOwn(fields, key) || !fields[key]?.trim()))
    ) return
  } else if (keep.length || Object.keys(fields).length) return
  const description = {
    test: "Test connection",
    apply: "Save credentials",
    disable: "Clear credentials and disable",
    environment: "Restore deployment defaults"
  }[mode]
  return {
    revision: mode === "test" ? current.revision : revision,
    restart: mode !== "test",
    edge: provider === "r2" && mode !== "test",
    provider,
    changes: [
      provider + " · " + description,
      ...replace ? secrets.map((key) => key + (keep.includes(key) ? " · keep" : " · replace")) : []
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
  key: Schema.NonEmptyString,
  storageFingerprint: Schema.String.check(Schema.isPattern(/^(?:[a-f0-9]{64})?$/)),
  storageOrigin: Schema.String.check(Schema.isPattern(/^(?:https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com)?$/))
})
