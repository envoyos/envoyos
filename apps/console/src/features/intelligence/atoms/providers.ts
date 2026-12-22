/**
 * Named provider connections.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { changeConnection, newConnection } from "@envoyos/protocol/ai/Connections"
import type { providers } from "@envoyos/protocol/ai/Profiles"
import type { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

/**
 * The owner's named provider keys, without their secrets.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const providersAtom = EnvoyosApiClient.query("intelligence", "connections", {
  reactivityKeys: queryKeys.providers.list,
  timeToLive: "1 minute"
})

/**
 * Store a new named provider key.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const addConnection = EnvoyosApiClient.runtime.fn<typeof newConnection.Type>()(
  Effect.fnUntraced(function*(payload) {
    const client = yield* EnvoyosApiClient

    return yield* client.intelligence.addConnection({ payload }).pipe(endpointWrite(queryKeys.providers.list))
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Rotate, enable or disable one provider key.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const updateConnection = Atom.family((id: typeof Uuid.Type) =>
  EnvoyosApiClient.runtime.fn<typeof changeConnection.Type>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.updateConnection({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.providers.changed(id))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Test one provider key against its provider. Resolves with the models the key can reach. Changes nothing.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testConnection = Atom.family((id: typeof Uuid.Type) =>
  EnvoyosApiClient.runtime.fn<typeof providers.Type>()(
    Effect.fnUntraced(function*(provider) {
      const client = yield* EnvoyosApiClient

      return yield* client.intelligence.testConnection({ params: { id }, payload: { provider } }).pipe(
        endpointWrite([])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
