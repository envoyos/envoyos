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
  "TELEMETRY_PROVIDER"
).pipe(Config.withDefault("local"))

/**
 * Error reporting is independent of the trace and log backend.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const errorProvider = Config.schema(
  Schema.Literals(["internal", "sentry", "axiom"]),
  "ERROR_PROVIDER"
).pipe(Config.withDefault("internal"))
