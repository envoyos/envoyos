/**
 * Notification transitions: Home registering this device for push, and a channel being disabled.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { type Channel, channelId } from "../world/notifications.ts"
import type { World } from "../world/World.ts"

const notifications = (world: World, channels: ReadonlyArray<Channel>, name: string, id: string) =>
  Store.change({ ...world, notifications: { channels } }, { resource: "channel", id, name })

/**
 * Register push `device` on `origin`. Like Core, registering the same device again replaces its channel and verifies
 * it at once.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const registerPush = Store.defineAction(
  "notifications.registerPush",
  (world: World, origin: string, device: string, label: string) => {
    const { channels } = world.notifications
    const previous = channels.find((row) => row.kind === "push" && row.origin === origin && row.device === device)
    const id = previous?.id ?? channelId(channels.length + 1)
    const channel: Channel = {
      id,
      label,
      kind: "push",
      origin,
      device,
      created: world.now,
      verified: world.now,
      disabled: null
    }

    return notifications(
      world,
      previous ? channels.map((row) => row.id === id ? channel : row) : [...channels, channel],
      "channel.registered",
      id
    )
  }
)

/**
 * Disable channel `id`. Alerts stop going there; the inbox still receives them.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const disableChannel = Store.defineAction("notifications.disableChannel", (world: World, id: string) => {
  const { channels } = world.notifications
  if (!channels.some((row) => row.id === id && row.disabled === null)) return Result.fail(new Missing())

  return notifications(
    world,
    channels.map((row) => row.id === id ? { ...row, disabled: world.now } : row),
    "channel.disabled",
    id
  )
})

/**
 * Every notification action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const notificationActions = [registerPush, disableChannel]
