/**
 * The overview's reads: the server's recent history and the workspace summary.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

import type { View } from "../../../lib/routeView.ts"

/**
 * The server's readings over one time window, for every chart card. The server keeps a day of them, so the charts
 * draw at once.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const trendsAtom = Atom.family((since: View["since"]) =>
  EnvoyosApiClient.query("overview", "trends", {
    query: { since },
    reactivityKeys: [...queryKeys.telemetry.list, ...queryKeys.home.list],
    timeToLive: "1 minute"
  })
)

/**
 * The workspace summary's AI spend and backup readings. A source the server could not read is `null`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const overviewSummaryAtom = EnvoyosApiClient.query("overview", "summary", {
  reactivityKeys: [...queryKeys.usage.list, ...queryKeys.recovery.list],
  timeToLive: "1 minute"
})
