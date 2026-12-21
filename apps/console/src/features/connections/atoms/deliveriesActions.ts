/**
 * Webhook replay.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const webhooksReplayAtom = EnvoyosApiClient.mutation("webhooks", "replay")

/**
 * Webhook replay for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliveriesCommands = {
  redeliver: ({ params }, get) => get.setResult(webhooksReplayAtom, {
    reactivityKeys: queryKeys.webhooks.invalidate,
    params,
    payload: { action: "retry" }
  })
} satisfies Record<string, Operation>
