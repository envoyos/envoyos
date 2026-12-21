/**
 * Legacy page projections over one telemetry panel, for the Database and Infrastructure pages until their own
 * migration items move them. The observability pages own their reads and list no records here.
 * @stability unstable
 * @since 0.0.1
 */
import type { panel } from "@envoyos/protocol/Telemetry"
import { Effect } from "effect"

import { type Projection, rows } from "../../../atoms/context.ts"
import { sampleAtom } from "../../../atoms/samples.ts"

const owned: Projection = () => Effect.succeed([])

function metricsProjection(name: typeof panel.Type): Projection {
  return Effect.fnUntraced(function*({ since }, get) {
    const { values, ...sample } = yield* get.result(sampleAtom(name, since))

    return [{ name: "Last sample", ...sample }, ...rows(values).map((item) => ({ ...item, ...sample }))]
  })
}

/**
 * Read one telemetry panel per page.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const telemetryQueries = {
  "logs": owned,
  "traces": owned,
  "metrics": owned,
  "errors": owned,
  "database": metricsProjection("database"),
  "infrastructure": metricsProjection("infrastructure")
} satisfies Record<string, Projection>
