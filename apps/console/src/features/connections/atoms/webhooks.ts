/**
 * Signed webhooks: endpoints, their deliveries and the writes on one endpoint or delivery.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { WebhookRegistration } from "@envoyos/protocol/Webhooks"
import { Effect, type Redacted } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Delivery, Webhook } from "../model/webhook.ts"

/**
 * Every webhook endpoint of the owner.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const webhooksAtom = Atom.mapResult(
  EnvoyosApiClient.query("webhooks", "list", {
    reactivityKeys: queryKeys.webhooks.list,
    timeToLive: "1 minute"
  }),
  (webhooks): ReadonlyArray<Webhook> => webhooks
)

/**
 * One endpoint's incoming and outgoing deliveries, newest first. An outgoing delivery shows the state of its current
 * generation.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const webhookDeliveriesAtom = Atom.family((id: string) =>
  Atom.mapResult(
    EnvoyosApiClient.query("webhooks", "history", {
      params: { id },
      reactivityKeys: queryKeys.webhooks.detail(id),
      timeToLive: "1 minute"
    }),
    ({ incoming, outgoing }): ReadonlyArray<Delivery> =>
      [
        ...outgoing.map(({ id, state, created }) => ({ id, state, created, direction: "outgoing" as const })),
        ...incoming.map(({ id, received }) => ({
          id,
          state: "received",
          created: received,
          direction: "incoming" as const
        }))
      ].sort((a, b) => b.created - a.created)
  )
)

/**
 * Register an incoming relay for an account or an outgoing subscription for an app, and resolve with its id.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const addWebhook = EnvoyosApiClient.runtime.fn<typeof WebhookRegistration.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.webhooks.create({ payload }).pipe(
      endpointWrite(queryKeys.webhooks.list),
      Effect.map(({ id }) => id)
    )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Enable or disable one endpoint at the version the owner reviewed, and resolve with its new version. A rotated key
 * since fails with `Conflict`.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const configureWebhook = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly enabled: boolean; readonly version: number }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.webhooks.configure({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.webhooks.changed(id)),
        Effect.map(({ version }) => version)
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Replace one endpoint's signing key. The other side must switch to the new key.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const rotateWebhookKey = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly key: Redacted.Redacted<string> }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.webhooks.rotate({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.webhooks.changed(id)),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Retry one failed outgoing delivery. Keyed by delivery; `webhook` names its endpoint, whose history changes.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const redeliver = Atom.family((delivery: string) =>
  EnvoyosApiClient.runtime.fn<{ readonly webhook: string }>()(
    Effect.fnUntraced(function*({ webhook }) {
      const client = yield* EnvoyosApiClient

      return yield* client.webhooks.replay({ params: { id: delivery }, payload: { action: "retry" } }).pipe(
        endpointWrite(queryKeys.webhooks.changed(webhook)),
        Effect.asVoid
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
