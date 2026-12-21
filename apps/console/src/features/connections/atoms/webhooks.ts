/**
 * Signed webhooks: endpoints, their deliveries and the writes on one endpoint or delivery.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { webhookRegistration } from "@envoyos/protocol/Webhooks"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"
import { Delivery, Webhook } from "../model/webhook.ts"
import { previewChange } from "./previewFixtures.ts"

const decodeWebhooks = Schema.decodeUnknownEffect(Schema.Array(Webhook))

const decodeDeliveries = Schema.decodeUnknownEffect(
  Schema.Struct({ id: Schema.String, deliveries: Schema.optionalKey(Schema.Array(Delivery)) })
)

/**
 * Every webhook endpoint of the owner.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const webhooksAtom = previewQuery(
  Atom.mapResult(
    EnvoyosApiClient.query("webhooks", "list", {
      reactivityKeys: queryKeys.webhooks.list,
      timeToLive: "1 minute"
    }),
    (webhooks): ReadonlyArray<Webhook> => webhooks
  ),
  (preview, get) => preview.list(previewView("webhooks"), get).pipe(Effect.flatMap(decodeWebhooks))
)

/**
 * One endpoint's incoming and outgoing deliveries, newest first. An outgoing delivery shows the state of its current
 * generation.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const webhookDeliveriesAtom = Atom.family((id: string) =>
  previewQuery(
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
    ),
    (preview, get) =>
      preview.list(previewView("webhooks"), get).pipe(
        Effect.flatMap(Effect.forEach((row) => decodeDeliveries(row))),
        Effect.map((rows) => rows.find((row) => row.id === id)?.deliveries ?? [])
      )
  )
)

/**
 * Register an incoming relay for an account or an outgoing subscription for an app.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const addWebhook = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof webhookRegistration.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.webhooks.create({ payload }).pipe(endpointWrite(queryKeys.webhooks.list), Effect.asVoid)
    })
  ),
  (payload, preview, get) => previewChange(preview, get, "addWebhook", payload, [webhooksAtom]).pipe(Effect.asVoid)
).pipe(Atom.setIdleTTL(0))

/**
 * Enable or disable one endpoint at the version the owner reviewed. A rotated key since fails with `Conflict`.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const configureWebhook = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly enabled: boolean; readonly version: number }>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.webhooks.configure({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.webhooks.changed(id)),
          Effect.asVoid
        )
      })
    ),
    (payload, preview, get) =>
      previewChange(preview, get, "changeWebhook", { ...payload, id }, [webhooksAtom]).pipe(Effect.asVoid)
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Replace one endpoint's signing key. The other side must switch to the new key.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const rotateWebhookKey = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly key: string }>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.webhooks.rotate({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.webhooks.changed(id)),
          Effect.asVoid
        )
      })
    ),
    (payload, preview, get) =>
      previewChange(preview, get, "rotateWebhook", { ...payload, id }, [webhooksAtom]).pipe(Effect.asVoid)
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Retry one failed outgoing delivery. Keyed by delivery; `webhook` names its endpoint, whose history changes.
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const redeliver = Atom.family((delivery: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly webhook: string }>()(
      Effect.fnUntraced(function*({ webhook }) {
        const client = yield* EnvoyosApiClient

        return yield* client.webhooks.replay({ params: { id: delivery }, payload: { action: "retry" } }).pipe(
          endpointWrite(queryKeys.webhooks.changed(webhook)),
          Effect.asVoid
        )
      })
    ),
    ({ webhook }, preview, get) =>
      previewChange(preview, get, "redeliver", { id: delivery }, [webhookDeliveriesAtom(webhook)]).pipe(Effect.asVoid)
  ).pipe(Atom.setIdleTTL(0))
)
