/**
 * Inbox receipts, until the inbox moves them to its own atoms.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const notificationsReadAtom = EnvoyosApiClient.mutation("notifications", "read")

const notificationsReadAllAtom = EnvoyosApiClient.mutation("notifications", "readAll")

/**
 * Mark one or every inbox message as read for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const notificationsCommands = {
  read: ({ params }, get) =>
    get.setResult(notificationsReadAtom, {
      reactivityKeys: queryKeys.notifications.changed(params.id),
      params
    }),

  readAll: (_input, get) =>
    get.setResult(notificationsReadAllAtom, { reactivityKeys: queryKeys.notifications.invalidate })
} satisfies Record<string, Operation>
