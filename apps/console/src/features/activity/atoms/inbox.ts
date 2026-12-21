/**
 * The inbox, its unread count, a message's delivery history and marking messages read.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { pageSizes } from "../../../lib/records.ts"
import { Delivery, type Folder, type InboxPage, Notice } from "../model/notice.ts"

const decodeNotices = Schema.decodeUnknownEffect(Schema.Array(Notice))
const decodeHistory = Schema.decodeUnknownEffect(Schema.Array(Delivery))
const decodeCount = Schema.decodeUnknownEffect(Schema.Struct({ count: Schema.Number }))

const folderAtom = Atom.family((folder: Folder) =>
  Atom.family((before: string) =>
    previewQuery<InboxPage, unknown>(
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
      ),
      (preview, get) =>
        preview.list({ ...previewView("inbox"), before, ...(folder === "unread" ? { inbox: "unread" } : {}) }, get)
          .pipe(
            Effect.flatMap(decodeNotices),
            // The fixture world slices pages by count, so a full page stands for a following one.
            Effect.map((items) => ({
              items,
              next: items.length === pageSizes.inbox ? items[items.length - 1]!.id : null
            }))
          )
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
 * The number of unread messages, for the navigation badge.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const unreadAtom = previewQuery<number, unknown>(
  Atom.mapResult(
    EnvoyosApiClient.query("notifications", "unread", {
      reactivityKeys: queryKeys.notifications.list,
      timeToLive: "1 minute"
    }),
    ({ count }) => count
  ),
  (preview, get) =>
    preview.list({ ...previewView("inbox"), inbox: "count" }, get).pipe(
      Effect.flatMap((rows) => decodeCount(rows[0])),
      Effect.map(({ count }) => count)
    )
)

/**
 * Where one message was delivered, and when.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const deliveryHistoryAtom = Atom.family((id: string) =>
  previewQuery<ReadonlyArray<Delivery>, unknown>(
    Atom.mapResult(
      EnvoyosApiClient.query("notifications", "inspect", {
        params: { id },
        reactivityKeys: queryKeys.notifications.detail(id),
        timeToLive: "1 minute"
      }),
      ({ history }) => history
    ),
    (preview, get) => preview.detail(previewView("inbox", id), get).pipe(Effect.flatMap(decodeHistory))
  )
)

const refreshPreview = (get: Atom.FnContext) =>
  Effect.sync(() => {
    get.refresh(inboxAtom("all", ""))
    get.refresh(inboxAtom("unread", ""))
    get.refresh(unreadAtom)
  })

/**
 * Record that the owner opened one message. Another message's receipt never shows as pending here.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const markRead = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        yield* client.notifications.read({ params: { id } }).pipe(
          endpointWrite(queryKeys.notifications.changed(id))
        )
      })
    ),
    (_input, preview, get) =>
      preview.write("read")({ row: { id }, params: { id }, key: crypto.randomUUID(), value: "" }, get).pipe(
        Effect.andThen(refreshPreview(get))
      )
  ).pipe(Atom.setIdleTTL("30 seconds"))
)

/**
 * Mark every unread message read.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const markAllRead = previewWrite(
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      yield* client.notifications.readAll().pipe(endpointWrite(queryKeys.notifications.invalidate))
    })
  ),
  (_input, preview, get) =>
    preview.write("readAll")({ row: {}, params: { id: "" }, key: crypto.randomUUID(), value: "" }, get).pipe(
      Effect.andThen(refreshPreview(get))
    )
).pipe(Atom.setIdleTTL(0))
