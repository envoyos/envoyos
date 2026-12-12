/**
 * Related records for the inspector.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"
import type { Entry, View } from "../features/records/model/records.ts"

import { integrationsBindingsAtom } from "./connections.ts"

const executionAttemptsAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("execution", "attempts", { params: { id }, reactivityKeys: queryKeys.runs.detail(id) })
)

const executionProgressAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("execution", "progress", { params: { id }, reactivityKeys: queryKeys.runs.detail(id) })
)

const runOriginAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("dashboard", "runOrigin", {
    params: { id },
    reactivityKeys: queryKeys.runs.detail(id)
  })
)

const schedulesHistoryAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("schedules", "history", { params: { id }, reactivityKeys: queryKeys.schedules.detail(id) })
)

const eventsDeliveriesAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("events", "deliveries", { params: { id }, reactivityKeys: queryKeys.events.detail(id) })
)

const webhooksHistoryAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("webhooks", "history", { params: { id }, reactivityKeys: queryKeys.webhooks.detail(id) })
)

const notificationsInspectAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("notifications", "inspect", {
    params: { id },
    reactivityKeys: queryKeys.notifications.detail(id)
  })
)

const agentsInspectAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("agents", "inspect", { params: { id }, reactivityKeys: queryKeys.intelligence.detail(id) })
)

/**
 * Load related records only while their inspector is open.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fnUntraced(
  function*({ page, id }: View, get: Atom.AtomContext): Effect.fn.Return<ReadonlyArray<Entry>, unknown> {
    switch (page) {
      case "runs":
      case "queues": {
        const [attempts, updates, origin] = yield* Effect.all([
          get.result(executionAttemptsAtom(id)),
          get.result(executionProgressAtom(id)),
          get.result(runOriginAtom(id))
        ], { concurrency: "unbounded" })

        return [...origin, ...attempts, ...updates]
      }
      case "schedules":
        return yield* get.result(schedulesHistoryAtom(id))
      case "events":
      case "activity":
        return yield* get.result(eventsDeliveriesAtom(id))
      case "accounts":
        return (yield* get.result(integrationsBindingsAtom)).filter((binding) => binding.connection === id)
      case "webhooks":
        return (yield* get.result(webhooksHistoryAtom(id))).outgoing
      case "inbox":
        return (yield* get.result(notificationsInspectAtom(id))).history.map((
          { content, ...item }
        ) => ({
          ...item,
          title: content.title
        }))
      case "agent-runs":
        return (yield* get.result(agentsInspectAtom(id))).steps
      default:
        return []
    }
  }
)
