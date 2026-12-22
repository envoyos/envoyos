/**
 * Delivery channels: the list, the Telegram checks and the writes that change a channel.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

const keys = queryKeys.settings.changed("channels")

/**
 * The owner's delivery channels.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const channelsAtom = EnvoyosApiClient.query("notifications", "channels", {
  reactivityKeys: queryKeys.settings.detail("channels"),
  timeToLive: "1 minute"
})

/**
 * Check the Telegram bot, its callback and the linked chat without sending a message.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const checkTelegram = EnvoyosApiClient.runtime.fn<void>()(() =>
  Effect.gen(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.notifications.telegramCheck().pipe(endpointWrite(keys))
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Create a private link that pairs a Telegram chat. Needs a fresh sign-in.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const inviteTelegram = EnvoyosApiClient.runtime.fn<void>()(() =>
  Effect.gen(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.notifications.telegramInvite().pipe(endpointWrite(keys))
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Send a sample alert through the delivery rules. It lands in the inbox, and muted channels stay silent.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testNotification = EnvoyosApiClient.runtime.fn<void>()(() =>
  Effect.gen(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.notifications.test().pipe(endpointWrite(queryKeys.notifications.invalidate))
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Disable one channel. Only that channel's row shows pending.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const disableChannel = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<void>()(() =>
    Effect.gen(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.notifications.disable({ params: { id } }).pipe(endpointWrite(keys))
    })
  ).pipe(Atom.setIdleTTL(0))
)
