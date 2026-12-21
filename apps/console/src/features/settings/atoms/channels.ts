/**
 * Delivery channels: the list, the Telegram checks and the writes that change a channel.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { Channel } from "../model/channel.ts"

const keys = queryKeys.settings.changed("channels")

const decodeChannels = Schema.decodeUnknownEffect(Schema.Array(Channel))

/**
 * The owner's delivery channels.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const channelsAtom = previewQuery(
  EnvoyosApiClient.query("notifications", "channels", {
    reactivityKeys: queryKeys.settings.detail("channels"),
    timeToLive: "1 minute"
  }),
  (preview, get) =>
    preview.list(previewView("notifications"), get).pipe(
      Effect.flatMap((rows) =>
        decodeChannels(rows.map((row) => ({
          id: row.id,
          label: row.name ?? row.label,
          kind: row.kind,
          origin: null,
          device: null,
          created: 0,
          verified: row.verified ?? null,
          disabled: row.disabled ?? null
        })))
      )
    )
)

const telegramState = Schema.decodeUnknownEffect(
  Schema.Struct({ state: Schema.Literal("unconfigured"), checkedAt: Schema.Int })
)

/**
 * Check the Telegram bot, its callback and the linked chat without sending a message.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const checkTelegram = previewWrite(
  EnvoyosApiClient.runtime.fn<void>()(() =>
    Effect.gen(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.notifications.telegramCheck().pipe(endpointWrite(keys))
    })
  ),
  (_input, preview, get) =>
    preview.write("checkTelegram")({ row: {}, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.flatMap(telegramState)
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Create a private link that pairs a Telegram chat. Needs a fresh sign-in. Preview has no bot, so it never pairs.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const inviteTelegram = previewWrite(
  EnvoyosApiClient.runtime.fn<void>()(() =>
    Effect.gen(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.notifications.telegramInvite().pipe(endpointWrite(keys))
    })
  ),
  () => Effect.never
).pipe(Atom.setIdleTTL(0))

const testId = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))

/**
 * Send a sample alert through the delivery rules. It lands in the inbox, and muted channels stay silent.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testNotification = previewWrite(
  EnvoyosApiClient.runtime.fn<void>()(() =>
    Effect.gen(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.notifications.test().pipe(endpointWrite(queryKeys.notifications.invalidate))
    })
  ),
  (_input, preview, get) =>
    preview.write("testNotification")({ row: {}, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.flatMap(testId)
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Disable one channel. Only that channel's row shows pending.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const disableChannel = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(() =>
      Effect.gen(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.notifications.disable({ params: { id } }).pipe(endpointWrite(keys))
      })
    ),
    (_input, preview, get) =>
      preview.write("disable")({ row: { id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => get.refresh(channelsAtom))),
        Effect.as({ id })
      )
  ).pipe(Atom.setIdleTTL(0))
)
