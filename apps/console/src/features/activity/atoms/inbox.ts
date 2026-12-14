/**
 * Inbox activity for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import type { Projection } from "../../../atoms/context.ts"

const notificationsListAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("notifications", "list", {
    query: before ? { before } : {},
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
  "inbox": Effect.fnUntraced(function*({ before }, get) {
    return (yield* get.result(notificationsListAtom(before))).map((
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
