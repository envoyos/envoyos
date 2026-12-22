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
import { unsimulated } from "@envoyos/preview/Transport"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `notifications` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const notificationsFixtures = {
  notifications: {
    // Domain B: execution, activity, access and data
    unread: (world) => ({ count: world.activity.notifications.filter((item) => item.read === null).length })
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
    test: () => unsimulated("notifications", "test"),
    preferences: () => unsimulated("notifications", "preferences"),
    save: () => unsimulated("notifications", "save"),
    channels: () => unsimulated("notifications", "channels"),
    telegramCheck: () => unsimulated("notifications", "telegramCheck"),
    telegramInvite: () => unsimulated("notifications", "telegramInvite"),
    register: () => unsimulated("notifications", "register"),
    verify: () => unsimulated("notifications", "verify"),
    disable: () => unsimulated("notifications", "disable"),

    // Domain B: execution, activity, access and data
    list: () => unsimulated("notifications", "list"),
    unread: () => Effect.map(world, notificationsFixtures.notifications.unread),
    readAll: () => unsimulated("notifications", "readAll"),
    inspect: () => unsimulated("notifications", "inspect"),
    read: () => unsimulated("notifications", "read")
  }))
