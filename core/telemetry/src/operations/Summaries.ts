/**
 * Read a single operational panel without coupling its availability to other sources.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { reject } from "@envoyos/integrations/Authority"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { Config, Effect, Option } from "effect"

import { httpLogMode, logPolicy } from "../LogPolicy.ts"
import { provider } from "../Provider.ts"
import * as Axiom from "./Axiom.ts"
import { panels } from "./Gauges.ts"
import { snapshot } from "./Process.ts"
import { interval } from "./Query.ts"

type Panel = typeof Telemetry.panel.Type

/**
 * Empty and stale sources never become healthy zeroes. All timestamps are Unix milliseconds.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const read = Effect.fn("Telemetry.summary")(function*(
  apps: ReadonlyArray<string>,
  panel: Panel,
  period: typeof Telemetry.window.Type = "15m"
) {
  const { from, to } = yield* interval(period)
  const source = Object.hasOwn(panels, panel) ? panels[panel as keyof typeof panels] : undefined
  const mode = yield* provider
  // A filtered stream would count only slow or failed requests and skew latency.
  const hosted = mode === "axiom" && ["overview", "applications", "authentication"].includes(panel) &&
    (yield* httpLogMode) === "all" && (yield* logPolicy).output === 9 &&
    Option.isSome(yield* Config.option(Config.Redacted("AXIOM_READ_TOKEN")))
  const scope = source ? "installation" : hosted ? "axiom" : "process"
  const query = Effect.gen(function*() {
    if (source) {
      const values = yield* source(apps, to, from)

      return { values, collectedAt: to, from }
    }

    if (scope === "axiom") return { ...yield* Axiom.requests(panel, apps, from, to), from }

    const local = yield* snapshot(panel, apps)

    if (!Object.keys(local.values).length) return yield* reject("Unavailable")

    return { ...local, collectedAt: to }
  })

  const result = yield* Effect.result(query.pipe(Effect.timeout("4 seconds")))
  const unavailable: typeof Telemetry.panelSummary.Type = {
    panel,
    scope,
    from,
    to,
    collectedAt: null,
    values: {},
    freshness: "unavailable"
  }

  if (result._tag === "Failure") return unavailable

  const { collectedAt } = result.success
  const freshness = collectedAt !== null && collectedAt <= to + 30000 && collectedAt >= to - 90000 ? "current" : "stale"

  return { panel, scope, to, ...result.success, freshness } satisfies typeof Telemetry.panelSummary.Type
}, outside("telemetry.summary"))
