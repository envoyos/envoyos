/**
 * Deployment selection for telemetry reads and exports.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Schema } from "effect"

/**
 * Local history is the default.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const provider = Config.schema(
  Schema.Literals(["local", "grafana", "axiom"]),
  "ENVOYOS_TELEMETRY_PROVIDER"
).pipe(Config.withDefault("local"))
