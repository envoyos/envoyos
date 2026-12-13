/**
 * Inbox, channel and quiet hour settings.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const inviteAtom = EnvoyosApiClient.mutation("notifications", "telegramInvite")
const notificationsReadAtom = EnvoyosApiClient.mutation("notifications", "read")

const notificationsReadAllAtom = EnvoyosApiClient.mutation("notifications", "readAll")

const notificationsDisableAtom = EnvoyosApiClient.mutation("notifications", "disable")

const notificationsSaveAtom = EnvoyosApiClient.mutation("notifications", "save")

/**
 * Inbox, channel and quiet hour settings for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const notificationsCommands = {
  inviteTelegram: (_input, get) => get.setResult(inviteAtom, { reactivityKeys: queryKeys.notifications.invalidate }),
  read: ({ params }, get) => get.setResult(notificationsReadAtom, {
    reactivityKeys: queryKeys.notifications.changed(params.id),
    params
  }),

  readAll: (_input, get) =>
    get.setResult(notificationsReadAllAtom, { reactivityKeys: queryKeys.notifications.invalidate }),

  disable: ({ params }, get) => get.setResult(notificationsDisableAtom, {
    reactivityKeys: queryKeys.notifications.invalidate,
    params
  }),

  quiet: ({ value }, get) => {
    const [start, end] = value.split("-").map(Number)

    return get.setResult(notificationsSaveAtom, {
      reactivityKeys: queryKeys.notifications.invalidate,
      payload: {
        app: "*",
        category: "*",
        rule: {
          channels: ["email", "telegram", "push"],
          urgentBypass: true,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          quiet: { start, end }
        }
      }
    })
  },

  clear: (_input, get) =>
    get.setResult(notificationsSaveAtom, {
      reactivityKeys: queryKeys.notifications.invalidate,
      payload: {
        app: "*",
        category: "*",
        rule: null
      }
    })
} satisfies Record<string, Operation>
