/**
 * Published events, their deliveries and replaying one.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * One page of events, newest first. Pass `""` for the first page, or the previous page's `next`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const eventsAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("events", "list", {
    query: before ? { before } : {},
    reactivityKeys: queryKeys.events.list,
    timeToLive: "1 minute"
  })
)

/**
 * Each subscriber's delivery of one event.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const eventDeliveriesAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("events", "deliveries", {
    params: { id },
    reactivityKeys: queryKeys.events.detail(id),
    timeToLive: "1 minute"
  })
)

/**
 * List the subscribers a replay would retry, without retrying any.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reviewReplay = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly reason: string }>()(
    Effect.fnUntraced(function*({ reason }) {
      const client = yield* EnvoyosApiClient

      return yield* client.events.replay({ params: { id }, payload: { reason, preview: true, action: "retry" } })
        .pipe(
          endpointWrite([])
        )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Retry the event's failed deliveries. Completed effects are skipped. The reason is kept in the replay audit.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const replayEvent = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly reason: string }>()(
    Effect.fnUntraced(function*({ reason }) {
      const client = yield* EnvoyosApiClient

      yield* client.events.replay({ params: { id }, payload: { reason, preview: false, action: "retry" } }).pipe(
        endpointWrite([...queryKeys.events.changed(id), ...queryKeys.runs.list])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
