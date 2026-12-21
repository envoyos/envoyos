/**
 * One rule for reading a log level or span result.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * How a record ended: `failed` for errors, failures, fatal logs and OpenTelemetry status code 2, `warning` for
 * warning logs, otherwise `ok`. Providers report the outcome as text (a log severity, a span status or an EnvoyOS
 * outcome), so the rule reads that text only.
 *
 * ```ts
 * import { outcome } from "./features/observability/model/outcome.ts"
 *
 * outcome("ERROR") // "failed"
 * outcome("warn") // "warning"
 * outcome("completed") // "ok"
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function outcome(value: string | null | undefined): "failed" | "warning" | "ok" {
  if (!value) return "ok"
  if (/error|fail|fatal|^2$/i.test(value)) return "failed"
  if (/^warn(ing)?$/i.test(value)) return "warning"

  return "ok"
}
