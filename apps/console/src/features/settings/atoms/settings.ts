/**
 * Notification preferences for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"

import type { Projection } from "../../../atoms/context.ts"

const infrastructure = EnvoyosApiClient.query("workspaceMaintenance", "infrastructure", {
  reactivityKeys: queryKeys.platform.list
})

const notificationsChannelsAtom = EnvoyosApiClient.query("notifications", "channels", {
  reactivityKeys: queryKeys.notifications.list
})

const notificationsPreferencesAtom = EnvoyosApiClient.query("notifications", "preferences", {
  reactivityKeys: queryKeys.notifications.list
})

/**
 * Read delivery channels and owner preferences.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const settingsQueries = {
  "services": (_view, get) => get.result(infrastructure),
  "notifications": (_view, get) => get.result(notificationsChannelsAtom),
  "settings": Effect.fnUntraced(function*(view, get) {
    if (view.area !== "delivery") return []

    return (yield* get.result(notificationsPreferencesAtom)).map((item) => ({
      name: (item.category === "*" ? "All categories" : item.category) + " for " +
        (item.app === "*" ? "all applications" : item.app),
      app: item.app,
      category: item.category,
      preference: item.rule
    }))
  })
} satisfies Record<string, Projection>
