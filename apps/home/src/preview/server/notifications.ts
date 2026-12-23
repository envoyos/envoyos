/**
 * The channel list and Home's push registration, served from the world. Home reads `channels` and calls `test` and
 * `disable`; the rest of the shared group answers `unsimulated`. Like Core, registering a device needs a recent
 * sign-in, and the test alert lands in the inbox.
 * @stability unstable
 * @since 0.0.1
 */
import { SessionActor } from "@envoyos/api/Security"
import { previewOrigin } from "@envoyos/client/Connection"
import * as Store from "@envoyos/preview/Store"
import { unsimulated } from "@envoyos/preview/Transport"
import { FreshSignInRequired } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { notify } from "../actions/activity.ts"
import { disableChannel, registerPush } from "../actions/notifications.ts"
import { HomeApi } from "../api.ts"
import { fixtures } from "../fixtures.ts"
import type { World } from "../world/World.ts"

const world = Store.read<World>()

// Test alerts get a fixed id per inbox size, so a replay answers the same.
const testId = (count: number) => "00000000-0000-4000-a000-" + String(count).padStart(12, "0")

const channels = HttpApiBuilder.group(HomeApi, "notifications", (handlers) =>
  handlers.handleAll({
    channels: () => Effect.map(world, fixtures.notifications.channels),
    test: Effect.fnUntraced(function*() {
      const next = yield* Store.act(notify, "system", "Test notification")

      return { id: testId(next.activity.inbox.length) }
    }),
    disable: Effect.fnUntraced(function*({ params }) {
      yield* Store.act(disableChannel, params.id)

      return { id: params.id }
    }),
    list: () => unsimulated("notifications", "list"),
    unread: () => unsimulated("notifications", "unread"),
    readAll: () => unsimulated("notifications", "readAll"),
    preferences: () => unsimulated("notifications", "preferences"),
    save: () => unsimulated("notifications", "save"),
    configured: () => unsimulated("notifications", "configured"),
    telegramCheck: () => unsimulated("notifications", "telegramCheck"),
    telegramInvite: () => unsimulated("notifications", "telegramInvite"),
    register: () => unsimulated("notifications", "register"),
    verify: () => unsimulated("notifications", "verify"),
    inspect: () => unsimulated("notifications", "inspect"),
    read: () => unsimulated("notifications", "read")
  }))

const push = HttpApiBuilder.group(HomeApi, "push:system", (handlers) =>
  handlers.handleAll({
    key: () => Effect.map(world, fixtures["push:system"].key),
    subscribe: Effect.fnUntraced(function*({ payload }) {
      if (!(yield* SessionActor).fresh) return yield* new FreshSignInRequired()

      const { destination, label } = payload
      const next = yield* Store.act(registerPush, previewOrigin, destination.device, label)
      const channel = next.notifications.channels.find((row) => row.device === destination.device)!

      return { id: channel.id, verification: "verified" }
    }),
    // Only a service worker renews, after the browser's push service replaces a subscription, and preview runs none.
    renew: () => unsimulated("push:system", "renew")
  }))

/**
 * The notification groups.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const notificationRoutes = [channels, push] as const
