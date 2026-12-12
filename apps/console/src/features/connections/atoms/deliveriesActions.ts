/**
 * Event and webhook replay.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const eventsReplayAtom = EnvoyosApiClient.mutation("events", "replay")

const webhooksReplayAtom = EnvoyosApiClient.mutation("webhooks", "replay")

/**
 * Event and webhook replay for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliveriesCommands = {
  previewReplay: ({ params, value }, get) => get.setResult(eventsReplayAtom, {
    params,
    payload: { preview: true, reason: value, action: "retry" }
  }),

  replay: ({ params, value }, get) => get.setResult(eventsReplayAtom, {
    reactivityKeys: [...queryKeys.events.changed(params.id), ...queryKeys.runs.invalidate],
    params,
    payload: { preview: false, reason: value, action: "retry" }
  }),

  redeliver: ({ params }, get) => get.setResult(webhooksReplayAtom, {
    reactivityKeys: queryKeys.webhooks.invalidate,
    params,
    payload: { action: "retry" }
  })
} satisfies Record<string, Operation>
