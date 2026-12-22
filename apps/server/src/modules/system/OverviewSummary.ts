/**
 * The Console overview's workspace summary: AI spend and backup readings in one read.
 * @stability unstable
 * @since 0.0.1
 */
import * as Reports from "@envoyos/ai/Reports"
import { overview, type OverviewSummary } from "@envoyos/api/Overview"
import { externalReports } from "@envoyos/recovery/External"
import { Clock, Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"

import { ownerPrincipal } from "../integrations/Principal.ts"

const day = 86_400_000

// Each source keeps its own failure, so one that cannot be read leaves only its own card unavailable.
const orNull = (source: string) => <A, E, R>(self: Effect.Effect<A, E, R>) =>
  self.pipe(
    Effect.catch((error) =>
      Effect.logWarning("Overview source unavailable", error).pipe(
        Effect.annotateLogs({ source }),
        Effect.as(null)
      )
    )
  )

/**
 * Reads the owner's AI spend over the last 30 UTC days, today included, and the backup service's readings.
 *
 * @internal
 */
export const overviewSummary = Effect.fn("Overview.summary")(function*(apps: ReadonlyArray<string>) {
  const now = yield* Clock.currentTimeMillis
  const from = (Math.floor(now / day) - 29) * day

  const [spend, backups] = yield* Effect.all([
    ownerPrincipal(apps).pipe(
      Effect.flatMap((actor) => Reports.costs(actor, from)),
      Effect.map((rows) => rows.reduce((sum, row) => sum + row.cost, 0)),
      orNull("ai")
    ),
    externalReports.pipe(orNull("recovery"))
  ], { concurrency: "unbounded" })

  return { spend, backups } satisfies typeof OverviewSummary.Type
})

/**
 * The Console overview's summary read. `OwnerSession` admits the request.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export function overviewRoutes(config: ServerConfig) {
  const apps = config.apps.map((app) => app.id)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(overview),
    "overview",
    (handlers) => handlers.handle("summary", () => overviewSummary(apps))
  )

  return { group: overview, layer }
}
