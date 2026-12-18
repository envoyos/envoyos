/**
 * Inbox, channel and quiet hour settings.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import { preference } from "@envoyos/protocol/Notifications"
import { Effect, Schema } from "effect"

import type { Operation } from "../../../atoms/operation.ts"

const checkAtom = EnvoyosApiClient.mutation("notifications", "telegramCheck")
const testAtom = EnvoyosApiClient.mutation("notifications", "test")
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
  checkTelegram: (_input, get) => get.setResult(checkAtom, { reactivityKeys: queryKeys.notifications.invalidate }),
  testNotification: (_input, get) => get.setResult(testAtom, { reactivityKeys: queryKeys.notifications.invalidate }),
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

  quiet: ({ row }, get) =>
    Schema.decodeUnknownEffect(preference)(row).pipe(
      Effect.flatMap((payload) =>
        get.setResult(notificationsSaveAtom, { payload, reactivityKeys: queryKeys.notifications.invalidate })
      )
    ),

  clear: ({ row }, get) =>
    Schema.decodeUnknownEffect(preference)({ app: row.app, category: row.category, rule: null }).pipe(
      Effect.flatMap((payload) =>
        get.setResult(notificationsSaveAtom, { payload, reactivityKeys: queryKeys.notifications.invalidate })
      )
    )
} satisfies Record<string, Operation>
