/**
 * One explicit selection overrides legacy per-signal environment detection.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Schema } from "effect"

/**
 * Unset preserves deployments with separate read and write credentials.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const provider = Config.schema(
  Schema.Literals(["local", "grafana", "axiom"]),
  "ENVOYOS_TELEMETRY_PROVIDER"
).pipe(Config.withDefault("legacy" as const))
