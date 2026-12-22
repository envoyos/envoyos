/**
 * The inbox, its unread count, a message's delivery history and marking messages read.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Folder, InboxPage } from "../model/notice.ts"

const folderAtom = Atom.family((folder: Folder) =>
  Atom.family((before: string) =>
    Atom.mapResult(
      EnvoyosApiClient.query("notifications", "list", {
        query: { ...(before ? { before } : {}), ...(folder === "unread" ? { unread: "true" as const } : {}) },
        reactivityKeys: queryKeys.notifications.list,
        timeToLive: "1 minute"
      }),
      ({ items, next }): InboxPage => ({
        items: items.map(({ content, read, ...item }) => ({
          ...item,
          ...content,
          status: read === null ? "Unread" : "Read"
        })),
        next
      })
    )
  )
)

/**
 * One page of an inbox folder, newest first. Pass `""` for the first page, or the previous page's `next`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inboxAtom = (folder: Folder, before: string) => folderAtom(folder)(before)

/**
 * The unread count as the server answers it. The Console bootstrap seeds it.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const unreadTotalAtom = EnvoyosApiClient.query("notifications", "unread", {
  reactivityKeys: queryKeys.notifications.list,
  timeToLive: "1 minute"
})

/**
 * The number of unread messages, for the navigation badge.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const unreadAtom = Atom.mapResult(unreadTotalAtom, ({ count }) => count)

/**
 * Where one message was delivered, and when.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const deliveryHistoryAtom = Atom.family((id: string) =>
  Atom.mapResult(
    EnvoyosApiClient.query("notifications", "inspect", {
      params: { id },
      reactivityKeys: queryKeys.notifications.detail(id),
      timeToLive: "1 minute"
    }),
    ({ history }) => history
  )
)

/**
 * Record that the owner opened one message. Another message's receipt never shows as pending here.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const markRead = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      yield* client.notifications.read({ params: { id } }).pipe(
        endpointWrite(queryKeys.notifications.changed(id))
      )
    })
  ).pipe(Atom.setIdleTTL("30 seconds"))
)

/**
 * Mark every unread message read.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const markAllRead = EnvoyosApiClient.runtime.fn<void>()(
  Effect.fnUntraced(function*() {
    const client = yield* EnvoyosApiClient

    yield* client.notifications.readAll().pipe(endpointWrite(queryKeys.notifications.invalidate))
  })
).pipe(Atom.setIdleTTL(0))
