/**
 * The `notifications` group: the inbox, delivery channels and preferences. Reads answer from the world through `notificationsFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { notifications } from "@envoyos/api/Notifications"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Conflict, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { readAllNotifications, readNotification } from "../actions/activity.ts"
import { disableChannel, registerChannel, savePreference, verifyChannel } from "../actions/settings.ts"
import { previewId } from "../ids.ts"
import { deliveryHistoryOf, inboxOf } from "../world/activity.ts"
import type { World } from "../world/World.ts"
import { cursorPage } from "./cursorPage.ts"

const world = Store.read<World>()

// Changing a delivery target needs a recent sign-in, which the panel can withdraw.
const freshSignIn = Effect.gen(function*() {
  if ((yield* world).platform.faults.freshSignIn) return yield* new FreshSignInRequired({})
})

/**
 * What each simulated read of `notifications` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const notificationsFixtures = {
  notifications: {
    // Domain A: platform, settings and overview
    preferences: (world) => world.settings.preferences,
    channels: (world) => world.settings.channels,
    // The preview simulates every channel kind, so each reads as set up.
    configured: () => ({ email: true, sms: true, push: true, telegram: true }),
    telegramCheck: (world) => ({ state: world.settings.telegram, checkedAt: world.now }),

    // Domain B: execution, activity, access and data
    list: (world) => cursorPage(inboxOf(world.activity), undefined, 50, (item) => item.id),
    unread: (world) => ({ count: inboxOf(world.activity).filter((item) => item.read === null).length })
  }
} satisfies Testing.Fixtures<typeof notifications, World>

/**
 * The `notifications` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const notificationsGroup = HttpApiBuilder.group(EnvoyosApi, "notifications", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    // The inbox belongs to domain B's world, so a test message answers its id without adding a row.
    test: Effect.fnUntraced(function*() {
      const { settings } = yield* world
      if (!settings.channels.some((channel) => channel.verified !== null && channel.disabled === null)) {
        return yield* new Conflict({})
      }

      return { id: previewId("notification", 9000) }
    }),
    preferences: () => Effect.map(world, notificationsFixtures.notifications.preferences),
    save: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(savePreference, payload)

      return payload
    }),
    channels: () => Effect.map(world, notificationsFixtures.notifications.channels),
    configured: () => Effect.map(world, notificationsFixtures.notifications.configured),
    telegramCheck: () => Effect.map(world, notificationsFixtures.notifications.telegramCheck),
    telegramInvite: Effect.fnUntraced(function*() {
      const { now, settings } = yield* world
      if (settings.telegram === "unconfigured" || settings.telegram === "unavailable") return yield* new Conflict({})

      return { url: "https://t.me/envoyos_preview_bot?start=preview", expires: now + 600_000 }
    }),
    register: Effect.fnUntraced(function*({ payload }) {
      yield* freshSignIn
      const { channels } = (yield* world).settings

      // The server keys a channel by its destination. Preview keeps no addresses, so the kind and label stand in.
      const previous = channels.find((channel) =>
        channel.kind === payload.destination.kind && channel.label === payload.label
      )
      const id = previous?.id ?? previewId("channel", 100 + channels.length)
      yield* Store.act(registerChannel, id, payload)

      // The server answers the code send's outcome. Preview never sends, so the provider always accepts.
      return { id, verification: "accepted" }
    }),
    verify: Effect.fnUntraced(function*({ params }) {
      yield* freshSignIn
      const next = yield* Store.act(verifyChannel, params.id)

      return { verified: next.settings.channels.find((channel) => channel.id === params.id)?.verified !== null }
    }),
    disable: Effect.fnUntraced(function*({ params }) {
      yield* freshSignIn
      yield* Store.act(disableChannel, params.id)

      return { id: params.id }
    }),

    // Domain B: execution, activity, access and data
    list: Effect.fnUntraced(function*({ query }) {
      const items = inboxOf((yield* world).activity).filter((item) =>
        (query.unread === undefined || (item.read === null) === (query.unread === "true")) &&
        (!query.app || item.content.app === query.app) &&
        (!query.category || item.content.category === query.category)
      )

      return cursorPage(items, query.before, 50, (item) => item.id)
    }),
    unread: () => Effect.map(world, notificationsFixtures.notifications.unread),
    readAll: Effect.fnUntraced(function*() {
      const { count } = notificationsFixtures.notifications.unread(yield* world)
      yield* Store.act(readAllNotifications)

      return { count }
    }),
    inspect: Effect.fnUntraced(function*({ params }) {
      const notification = inboxOf((yield* world).activity).find((item) => item.id === params.id)
      if (!notification) return yield* new Missing({})

      return deliveryHistoryOf(notification)
    }),
    read: Effect.fnUntraced(function*({ params }) {
      return notificationsFixtures.notifications.unread(yield* Store.act(readNotification, params.id))
    })
  }))
