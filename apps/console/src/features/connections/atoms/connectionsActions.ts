/**
 * Provider consent and bindings.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { consentOrigins } from "@envoyos/protocol/Integrations"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"

import type { Operation } from "../../../atoms/operation.ts"
import { consentUrl } from "../model/consentUrl.ts"

const reconnectGoogleAtom = EnvoyosApiClient.mutation("integrations", "oauth")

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

    const url = yield* consentUrl(consent.url, consentOrigins.google)

    return { url }
  }),

  unbind: ({ params, row }, get) =>
    Effect.flatMap(
      Schema.decodeUnknownEffect(Schema.Struct({ id: BindingId }))(params),
      (params) =>
        get.setResult(integrationsRevokeAtom, {
          reactivityKeys: queryKeys.connections.invalidate,
          params,
          payload: { revision: Number(row.revision) }
        })
    )
} satisfies Record<string, Operation>
