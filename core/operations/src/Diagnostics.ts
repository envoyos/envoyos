/**
 * Bounded local and Axiom diagnostics for an authenticated operator.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { reject } from "@envoyos/integrations/Authority"
import * as Telemetry from "@envoyos/protocol/Telemetry"
import { LocalHistory } from "@envoyos/telemetry/Local"
import type { Selection } from "@envoyos/telemetry/Records"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { Effect, Option, Schema } from "effect"

import * as Axiom from "./Axiom.ts"
import { interval } from "./Query.ts"

/**
 * Use the hosted read path only when a separate read credential is configured.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const read = Effect.fn("Telemetry.diagnostics")(function*(
  selection: Selection,
  period: typeof Telemetry.window.Type = "15m"
) {
  if (selection.kind !== "trace" && selection.app !== undefined && !Schema.is(Telemetry.application)(selection.app)) {
    return yield* reject("Invalid")
  }

  if (selection.kind === "trace" && !Schema.is(Telemetry.traceId)(selection.id)) return yield* reject("Invalid")

  if (selection.kind === "logs" && selection.trace !== undefined && !Schema.is(Telemetry.traceId)(selection.trace)) {
    return yield* reject("Invalid")
  }
  const { from, to } = yield* interval(period)
  const config = yield* TelemetryConfig
  if (config.provider === "local") {
    const history = yield* Effect.serviceOption(LocalHistory)

    if (Option.isNone(history)) return yield* reject("Unavailable")

    return {
      source: "local",
      from,
      to,
      ...history.value.read(selection, from, to)
    } satisfies typeof Telemetry.records.Type
  }

  const token = config.axiom.readToken
  if (token === undefined) return yield* reject("Unavailable")
  const { rows, truncated } = yield* Axiom.read(selection, from, to, token)

  return {
    source: "axiom",
    from,
    to,
    truncated,
    rows: rows.filter((row) => row.at >= from && row.at <= to)
  } satisfies typeof Telemetry.records.Type
}, outside("telemetry.diagnostics"))
