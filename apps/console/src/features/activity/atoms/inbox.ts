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

const notificationsInspectAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("notifications", "inspect", {
    params: { id },
    reactivityKeys: queryKeys.notifications.detail(id)
  })
)

/**
 * Read the inbox and its delivery history.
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

/**
 * Show notification delivery history.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inboxDetails = {
  inbox: ({ id }, get) =>
    get.result(notificationsInspectAtom(id)).pipe(
      Effect.map(({ history }) => history.map(({ content, ...item }) => ({ ...item, title: content.title })))
    )
} satisfies Record<string, Projection>
