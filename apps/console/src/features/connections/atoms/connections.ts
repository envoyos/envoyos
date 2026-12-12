/**
 * Connections projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { type Projection, rows } from "../../../atoms/context.ts"

const integrationsConnectionsAtom = EnvoyosApiClient.query("integrations", "connections", {
  reactivityKeys: queryKeys.connections.list
})

const integrationsBindingsAtom = EnvoyosApiClient.query("integrations", "bindings", {
  reactivityKeys: queryKeys.connections.list
})

const integrationsOperationsAtom = EnvoyosApiClient.query("integrations", "operations", {
  query: {},
  reactivityKeys: queryKeys.connections.list
})

const integrationsHistoryAtom = EnvoyosApiClient.query("integrations", "history", {
  reactivityKeys: queryKeys.connections.list
})

const webhooksListAtom = EnvoyosApiClient.query("webhooks", "list", {
  reactivityKeys: queryKeys.webhooks.list
})

/**
 * Read connections endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const connectionsQueries = {
  "accounts": (_view, get) => get.result(integrationsConnectionsAtom),
  "bindings": (_view, get) => get.result(integrationsBindingsAtom).pipe(Effect.map(rows)),
  "integrations": (_view, get) => get.result(integrationsOperationsAtom),
  "executions": (_view, get) => get.result(integrationsHistoryAtom),
  "webhooks": (_view, get) => get.result(webhooksListAtom)
} satisfies Record<string, Projection>

const webhooksHistoryAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("webhooks", "history", { params: { id }, reactivityKeys: queryKeys.webhooks.detail(id) })
)

/**
 * Related records loaded when the inspector opens.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const connectionsDetails = {
  accounts: ({ id }, get) =>
    get.result(integrationsBindingsAtom).pipe(
      Effect.map((bindings) => bindings.filter((binding) => binding.connection === id))
    ),
  webhooks: ({ id }, get) => get.result(webhooksHistoryAtom(id)).pipe(Effect.map((history) => history.outgoing))
} satisfies Record<string, Projection>
