/**
 * Provider changes are one-way. Only modes and the configuration revision reach host status.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const mode = Schema.Literals(["environment", "managed", "disabled"])
const revision = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/** @internal */
export const HostProviders = Schema.Struct({
  revision,
  r2: mode,
  telegram: mode,
  axiom: mode
})

/** @internal */
export const ProviderRequest = Schema.Struct({
  action: Schema.Literal("provider"),
  provider: Schema.Literals(["r2", "telegram", "axiom"]),
  mode: Schema.Literals(["test", "apply", "disable", "environment"]),
  revision,
  fields: Schema.Record(Schema.String, Schema.String.check(Schema.isMaxLength(4096)))
})

/**
 * Authenticated envelope plus the public storage origin needed by the edge.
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
