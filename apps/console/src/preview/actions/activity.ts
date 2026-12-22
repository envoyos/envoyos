/**
 * The activity domain's actions: read, read all, archive and notify, named `activity.<verb>`. Write handlers and the
 * panel use the same ones, so both replay after a reload. Each announces `notification.updated` or
 * `notification.created`, which refreshes the inbox and its unread count.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import type { Notification } from "../world/activity.ts"
import type { World } from "../world/World.ts"
import { find, replace } from "./records.ts"

const withNotifications = (world: World, notifications: ReadonlyArray<Notification>): World => ({
  ...world,
  activity: { ...world.activity, notifications }
})

/**
 * Mark one notification read. Reading a read one changes nothing.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const readNotification = Store.defineAction(
  "activity.read",
  (world: World, id: string) =>
    Result.flatMap(find(world.activity.notifications, (item) => item.id === id), () =>
      Store.change(
        withNotifications(
          world,
          replace(
            world.activity.notifications,
            (item) => item.id === id,
            (item) => ({ ...item, read: item.read ?? world.now })
          )
        ),
        { resource: "notification", id, name: "notification.updated" }
      ))
)

/**
 * Mark every notification read.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const readAllNotifications = Store.defineAction("activity.readAll", (world: World) =>
  Store.change(
    withNotifications(world, world.activity.notifications.map((item) => ({ ...item, read: item.read ?? world.now }))),
    { resource: "notification", id: "all", name: "notification.updated" }
  ))

/**
 * Archive a notification: it leaves the inbox. The slice keeps it, so a later notification never reuses its id.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const archiveNotification = Store.defineAction(
  "activity.archive",
  (world: World, id: string) =>
    Result.flatMap(find(world.activity.notifications, (item) => item.id === id), () =>
      Store.change(
        { ...world, activity: { ...world.activity, archived: [...world.activity.archived, id] } },
        { resource: "notification", id, name: "notification.updated" }
      ))
)

const kinds = {
  normal: {
    category: "digest",
    title: "Your weekly digest is ready",
    summary: "Open Tide to read this week's summary."
  },
  urgent: {
    category: "security",
    title: "New sign-in from an unknown device",
    summary: "Someone signed in from a new browser. Review your sessions if this wasn't you."
  }
} as const

/**
 * A new notification arrives in the inbox, as normal or urgent.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const notify = Store.defineAction("activity.notify", (world: World, urgency: "normal" | "urgent") => {
  const id = previewId("notification", 1_000_000 + world.activity.notifications.length)
  const notification: Notification = {
    id,
    content: { ...kinds[urgency], app: urgency === "urgent" ? "system" : "tide", urgency, dedupe: "notify:" + id },
    updated: world.now,
    count: 1,
    read: null
  }

  return Store.change(
    withNotifications(world, [notification, ...world.activity.notifications]),
    { resource: "notification", id, name: "notification.created" }
  )
})

/**
 * Every activity action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const activityActions: ReadonlyArray<Store.AnyAction<World>> = [
  readNotification,
  readAllNotifications,
  archiveNotification,
  notify
]
