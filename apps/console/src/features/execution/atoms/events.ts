/**
 * Published events, their deliveries and replaying one.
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
import { Delivery, Event, type EventsPage } from "../model/event.ts"

const decodeEvents = Schema.decodeUnknownEffect(Schema.Array(Event))
const decodeDeliveries = Schema.decodeUnknownEffect(Schema.Array(Delivery))
const decodeSubscribers = Schema.decodeUnknownEffect(Schema.Array(Schema.String))

/**
 * One page of events, newest first. Pass `""` for the first page, or the previous page's `next`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const eventsAtom = Atom.family((before: string) =>
  previewQuery<EventsPage, unknown>(
    EnvoyosApiClient.query("events", "list", {
      query: before ? { before } : {},
      reactivityKeys: queryKeys.events.list,
      timeToLive: "1 minute"
    }),
    (preview, get) =>
      preview.list({ ...previewView("events"), before }, get).pipe(
        Effect.flatMap(decodeEvents),
        // The fixture world slices pages by count, so a full page stands for a following one.
        Effect.map((items) => ({
          items,
          next: items.length === pageSizes.events ? items[items.length - 1]!.id : null
        }))
      )
  )
)

/**
 * Each subscriber's delivery of one event.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const eventDeliveriesAtom = Atom.family((id: string) =>
  previewQuery<ReadonlyArray<Delivery>, unknown>(
    EnvoyosApiClient.query("events", "deliveries", {
      params: { id },
      reactivityKeys: queryKeys.events.detail(id),
      timeToLive: "1 minute"
    }),
    (preview, get) => preview.detail(previewView("events", id), get).pipe(Effect.flatMap(decodeDeliveries))
  )
)

const previewRow = (id: string, reason: string) => ({
  row: { id },
  params: { id },
  key: crypto.randomUUID(),
  value: reason
})

/**
 * List the subscribers a replay would retry, without retrying any.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reviewReplay = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly reason: string }>()(
      Effect.fnUntraced(function*({ reason }) {
        const client = yield* EnvoyosApiClient

        return yield* client.events.replay({ params: { id }, payload: { reason, preview: true, action: "retry" } })
          .pipe(
            endpointWrite([])
          )
      })
    ),
    ({ reason }, preview, get) =>
      preview.write("previewReplay")(previewRow(id, reason), get).pipe(Effect.flatMap(decodeSubscribers))
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Retry the event's failed deliveries. Completed effects are skipped. The reason is kept in the replay audit.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const replayEvent = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly reason: string }>()(
      Effect.fnUntraced(function*({ reason }) {
        const client = yield* EnvoyosApiClient

        yield* client.events.replay({ params: { id }, payload: { reason, preview: false, action: "retry" } }).pipe(
          endpointWrite([...queryKeys.events.changed(id), ...queryKeys.runs.list])
        )
      })
    ),
    ({ reason }, preview, get) =>
      preview.write("replay")(previewRow(id, reason), get).pipe(
        Effect.andThen(Effect.sync(() => get.refresh(eventDeliveriesAtom(id))))
      )
  ).pipe(Atom.setIdleTTL(0))
)
