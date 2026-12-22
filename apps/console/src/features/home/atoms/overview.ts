/**
 * The overview's readings and its workspace summary, each read in one request.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

import type { View } from "../../../lib/routeView.ts"
import { overviewPanels, type Readings } from "../model/readings.ts"

/**
 * Every overview card for one time window. A panel the server could not read is `unavailable` on its own, so one
 * slow source never fails the page. Only the server's Unauthorized handler signs the owner out.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const overviewAtom = Atom.family((since: View["since"]) =>
  Atom.mapResult(
    EnvoyosApiClient.query("telemetry", "readings", {
      query: { panels: overviewPanels, since },
      reactivityKeys: [...queryKeys.telemetry.list, ...queryKeys.home.list],
      timeToLive: "1 minute"
    }),
    (readings): Readings => readings
  )
)

/**
 * The workspace summary's AI spend and backup readings. A source the server could not read is `null`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const overviewSummaryAtom = EnvoyosApiClient.query("dashboard", "overviewSummary", {
  reactivityKeys: [...queryKeys.usage.list, ...queryKeys.recovery.list],
  timeToLive: "1 minute"
})
