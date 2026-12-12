/**
 * Provider consent and bindings.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"

import type { Operation } from "../../../atoms/operation.ts"

const reconnectGoogleAtom = EnvoyosApiClient.mutation("integrations", "google")

const integrationsRevokeAtom = EnvoyosApiClient.mutation("integrations", "revoke")

const integrationsTestAtom = EnvoyosApiClient.mutation("integrations", "test")

const integrationsDisconnectAtom = EnvoyosApiClient.mutation("integrations", "disconnect")

/**
 * Provider consent and bindings for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connectionsCommands = {
  test: ({ params }, get) => get.setResult(integrationsTestAtom, {
    reactivityKeys: queryKeys.connections.invalidate,
    params
  }),

  disconnect: ({ params }, get) => get.setResult(integrationsDisconnectAtom, {
    reactivityKeys: queryKeys.connections.invalidate,
    params
  }),

  reconnect: Effect.fnUntraced(function*({ params, row, value }, get) {
    const consent = yield* get.setResult(reconnectGoogleAtom, {
      payload: { label: String(row.label), reconnect: params.id, operations: value.trim().split(/[,\s]+/) }
    })

    const url = yield* Effect.try(() => new URL(consent.url))

    if (url.origin !== "https://accounts.google.com") return yield* Effect.fail("Invalid Google consent origin")

    return { url: url.href }
  }),

  unbind: ({ params, row }, get) => get.setResult(integrationsRevokeAtom, {
    reactivityKeys: queryKeys.connections.invalidate,
    params,
    payload: { revision: Number(row.revision) }
  })
} satisfies Record<string, Operation>
