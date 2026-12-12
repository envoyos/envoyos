/**
 * Connections projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { type Projection, rows } from "./context.ts"

const notificationsListAtom = Atom.family((before: string) =>
  EnvoyosApiClient.query("notifications", "list", {
    query: before ? { before } : {},
    reactivityKeys: queryKeys.notifications.list
  })
)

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

const notificationsChannelsAtom = EnvoyosApiClient.query("notifications", "channels", {
  reactivityKeys: queryKeys.notifications.list
})

const notificationsPreferencesAtom = EnvoyosApiClient.query("notifications", "preferences", {
  reactivityKeys: queryKeys.notifications.list
})

/**
 * Read connections endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const connectionsQueries = {
  "inbox": Effect.fnUntraced(function*({ before }, get) {
    return (yield* get.result(notificationsListAtom(before))).map((
      { content, read, ...item }
    ) => ({
      ...item,
      ...content,
      status: read === null ? "Unread" : "Read"
    }))
  }),
  "accounts": (_view, get) => get.result(integrationsConnectionsAtom),
  "bindings": (_view, get) => get.result(integrationsBindingsAtom).pipe(Effect.map(rows)),
  "integrations": (_view, get) => get.result(integrationsOperationsAtom),
  "executions": (_view, get) => get.result(integrationsHistoryAtom),
  "webhooks": (_view, get) => get.result(webhooksListAtom),
  "notifications": (_view, get) => get.result(notificationsChannelsAtom),
  "settings": Effect.fnUntraced(function*(_view, get) {
    return (yield* get.result(notificationsPreferencesAtom)).map((item) => ({
      name: (item.category === "*" ? "All categories" : item.category) + " for " +
        (item.app === "*" ? "all applications" : item.app),
      preference: item.rule
    }))
  })
} satisfies Record<string, Projection>

const webhooksHistoryAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("webhooks", "history", { params: { id }, reactivityKeys: queryKeys.webhooks.detail(id) })
)

const notificationsInspectAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("notifications", "inspect", {
    params: { id },
    reactivityKeys: queryKeys.notifications.detail(id)
  })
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
  webhooks: ({ id }, get) => get.result(webhooksHistoryAtom(id)).pipe(Effect.map((history) => history.outgoing)),
  inbox: ({ id }, get) =>
    get.result(notificationsInspectAtom(id)).pipe(
      Effect.map(({ history }) => history.map(({ content, ...item }) => ({ ...item, title: content.title })))
    )
} satisfies Record<string, Projection>
