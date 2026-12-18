/**
 * Inbox activity for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Data, Effect } from "effect"
import { Atom } from "effect/reactivity"

import type { Projection } from "../../../atoms/context.ts"

class InboxFilter extends Data.Class<{ before: string; unread: boolean }> {}

const unreadCount = EnvoyosApiClient.query("notifications", "unread", {
  reactivityKeys: queryKeys.notifications.list
})

const notificationsListAtom = Atom.family(({ before, unread }: InboxFilter) =>
  EnvoyosApiClient.query("notifications", "list", {
    query: { ...(before ? { before } : {}), ...(unread ? { unread: "true" as const } : {}) },
    reactivityKeys: queryKeys.notifications.list
  })
)

/**
 * Read the inbox.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inboxQueries = {
  "inbox": Effect.fnUntraced(function*({ before, inbox }, get) {
    if (inbox === "count") return [yield* get.result(unreadCount)]

    const filter = new InboxFilter({ before, unread: inbox === "unread" })
    return (yield* get.result(notificationsListAtom(filter))).map((
      { content, read, ...item }
    ) => ({
      ...item,
      ...content,
      status: read === null ? "Unread" : "Read"
    }))
  })
} satisfies Record<string, Projection>

const inspect = Atom.family((id: string) => EnvoyosApiClient.query("notifications", "inspect", {
  params: { id },
  reactivityKeys: queryKeys.notifications.detail(id)
}))

/** @internal */
export const deliveryHistory: Projection = Effect.fnUntraced(function*({ id }, get) {
  return (yield* get.result(inspect(id))).history
})
