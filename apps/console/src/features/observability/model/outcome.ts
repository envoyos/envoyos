/**
 * One rule for reading a log level or span result.
 * @stability unstable
 * @since 0.0.1
 */
import type { StatusKind } from "@envoyos/ui/status"

import { statusKind } from "../../../components/Status.tsx"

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

/**
 * The status mark of a record's outcome, so the Result cell matches the bar colour and the failure counts. A failed or
 * warning outcome takes its own mark; any other text keeps the shared one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function outcomeKind(value: string): StatusKind {
  const result = outcome(value)
  return result === "ok" ? statusKind(value) : result
}
