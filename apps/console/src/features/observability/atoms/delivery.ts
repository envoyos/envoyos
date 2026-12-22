/**
 * Telemetry delivery health.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { TimeWindow } from "@envoyos/protocol/Telemetry"
import { Atom } from "effect/reactivity"

import { refreshWhileVisible } from "../../../atoms/refreshPolicy.ts"

/**
 * Exported, dropped and redacted counts since the API started, and the error reports of the window.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const deliveryAtom = Atom.family((since: typeof TimeWindow.Type) =>
  EnvoyosApiClient.query("telemetry", "delivery", {
    query: { since },
    reactivityKeys: queryKeys.telemetry.list,
    timeToLive: "1 minute"
  })
)

/**
 * Delivery for the last hour, polled every 20 seconds while the page is visible.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const deliveryStatusAtom = deliveryAtom("1h").pipe(refreshWhileVisible(() => "20 seconds"))
