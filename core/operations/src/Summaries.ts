/**
 * Read a single operational panel without coupling its availability to other sources.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { reject } from "@envoyos/integrations/Authority"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { Effect } from "effect"

import * as Axiom from "./Axiom.ts"
import { activeSlugs, panels } from "./Gauges.ts"
import { snapshot } from "./Process.ts"
import { interval } from "./Query.ts"

type Panel = typeof Telemetry.Panel.Type

/**
 * Empty and stale sources never become healthy zeroes. All timestamps are Unix milliseconds.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const read = Effect.fn("Summaries.read")(function*(
  apps: ReadonlyArray<string>,
  panel: Panel,
  period: typeof Telemetry.TimeWindow.Type = "15m"
) {
  const { from, to } = yield* interval(period)
  const source = Object.hasOwn(panels, panel) ? panels[panel as keyof typeof panels] : undefined
  const config = yield* TelemetryConfig
  // A filtered stream would count only slow or failed requests and skew latency.
  const hosted = config.provider === "axiom" && ["overview", "applications", "authentication"].includes(panel) &&
    config.http.mode === "all" && config.logs.output === 9 && config.axiom.readToken !== undefined
  const scope = source ? "installation" : hosted ? "axiom" : "process"
  const query = Effect.gen(function*() {
    if (source) {
      const slugs = yield* activeSlugs
      const values = yield* source([...apps, ...slugs.keys()], to, from)
      // Panels name an installed app by its slug, as metrics and Console do.
      const named = Object.entries(values).map(([key, value]) => {
        const dot = key.lastIndexOf(".")
        const slug = slugs.get(key.slice(0, dot))

        return [slug === undefined ? key : slug + key.slice(dot), value] as const
      })

      return { values: Object.fromEntries(named), collectedAt: to, from }
    }

    if (scope === "axiom") return { ...yield* Axiom.requests(panel, apps, from, to), from }

    const local = yield* snapshot(panel, apps)

    if (!Object.keys(local.values).length) return yield* reject("Unavailable")

    return { ...local, collectedAt: to }
  })

  // A source that rejects is simply unavailable. Any other failure is a broken reader, so it is logged before the
  // panel reads as unavailable like the rest.
  const result = yield* Effect.result(query.pipe(
    Effect.timeout("4 seconds"),
    Effect.tapError((error) =>
      error._tag === "IntegrationError"
        ? Effect.void
        : Effect.logWarning("Operational panel read failed", { panel, scope, error })
    )
  ))
  const unavailable: typeof Telemetry.PanelSummary.Type = {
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

  return { panel, scope, to, ...result.success, freshness } satisfies typeof Telemetry.PanelSummary.Type
}, outside("telemetry.summary"))
