/**
 * The status kind of a log level. A level is a severity, not an outcome, so it has its own table.
 * @stability unstable
 * @since 0.0.1
 */
import type { Level } from "@envoyos/protocol/Telemetry"
import type { StatusKind } from "@envoyos/ui/status"

/**
 * A log level as the server filters and reports it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Severity = typeof Level.Type

/**
 * A log level's kind: errors fail, warnings warn, and information keeps the colour of its bars.
 *
 * ```ts
 * import { severityKind } from "./features/observability/model/severity.ts"
 *
 * severityKind("warning") // "warning"
 * ```
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const severityKinds: Readonly<Record<Severity, StatusKind>> = {
  error: "failed",
  warning: "warning",
  info: "info"
}

/**
 * The kind of a level as text, as host diagnostics report it (`Error`, `Warning`, `Info`, `Other`). Anything that is
 * not a known level is neutral.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function severityKind(value: string): StatusKind {
  const name = value.toLowerCase()
  return Object.hasOwn(severityKinds, name) ? severityKinds[name as Severity] : "neutral"
}
