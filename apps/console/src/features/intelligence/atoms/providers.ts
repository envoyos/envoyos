/**
 * Named provider connections.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { type changeConnection, connection, type newConnection } from "@envoyos/protocol/ai/Connections"
import type { providers } from "@envoyos/protocol/ai/Profiles"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, previewView, previewWrite } from "../../../atoms/preview.ts"

const decodeConnections = Schema.decodeUnknownEffect(Schema.Array(connection))

const decodeIdentified = Schema.decodeUnknownEffect(Schema.Struct({ id: Uuid }))

const decodeModels = Schema.decodeUnknownEffect(Schema.Array(Schema.String))

/**
 * The owner's named provider keys, without their secrets.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const providersAtom = previewQuery(
  EnvoyosApiClient.query("intelligence", "connections", {
    reactivityKeys: queryKeys.providers.list,
    timeToLive: "1 minute"
  }),
  (preview, get) => preview.list(previewView("providers"), get).pipe(Effect.flatMap(decodeConnections))
)

/**
 * Store a new named provider key.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const addConnection = previewWrite(
  EnvoyosApiClient.runtime.fn<typeof newConnection.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.addConnection({ payload }).pipe(endpointWrite(queryKeys.providers.list))
    })
  ),
  (payload, preview, get) =>
    preview.write("addConnection")({ row: payload, params: { id: "" }, key: "", value: "" }, get).pipe(
      Effect.flatMap(decodeIdentified),
      Effect.tap(() => Effect.sync(() => get.refresh(providersAtom)))
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Rotate, enable or disable one provider key.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const updateConnection = Atom.family((id: typeof Uuid.Type) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof changeConnection.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.intelligence.updateConnection({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.providers.changed(id))
        )
      })
    ),
    (payload, preview, get) =>
      preview.write("updateConnection")({ row: { ...payload, id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.flatMap(decodeIdentified),
        Effect.tap(() => Effect.sync(() => get.refresh(providersAtom)))
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Test one provider key against its provider. Resolves with the models the key can reach. Changes nothing.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testConnection = Atom.family((id: typeof Uuid.Type) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof providers.Type>()(
      Effect.fnUntraced(function*(provider) {
        const client = yield* EnvoyosApiClient

        return yield* client.intelligence.testConnection({ params: { id }, payload: { provider } }).pipe(
          endpointWrite([])
        )
      })
    ),
    (provider, preview, get) =>
      preview.write("testConnection")({ row: { id, provider }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.flatMap(decodeModels)
      )
  ).pipe(Atom.setIdleTTL(0))
)
