/**
 * Validated operator actions and their endpoint inputs.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import type { Atom } from "effect/reactivity"
import type { Change } from "../features/records/model/actions.ts"

const executionRetryAtom = EnvoyosApiClient.mutation("execution", "retry")
const executionCancelAtom = EnvoyosApiClient.mutation("execution", "cancel")
const schedulesTriggerAtom = EnvoyosApiClient.mutation("schedules", "trigger")
const machinesDrainAtom = EnvoyosApiClient.mutation("machines", "drain")
const notificationsReadAtom = EnvoyosApiClient.mutation("notifications", "read")
const notificationsReadAllAtom = EnvoyosApiClient.mutation("notifications", "readAll")
const reconnectGoogleAtom = EnvoyosApiClient.mutation("integrations", "google")
const integrationsRevokeAtom = EnvoyosApiClient.mutation("integrations", "revoke")
const dashboardChangeAccessAtom = EnvoyosApiClient.mutation("dashboard", "changeAccess")
const telemetrySilenceAtom = EnvoyosApiClient.mutation("telemetry", "silence")
const agentsCancelAtom = EnvoyosApiClient.mutation("agents", "cancel")
const mcpCloseAtom = EnvoyosApiClient.mutation("mcp", "close")
const notificationsDisableAtom = EnvoyosApiClient.mutation("notifications", "disable")
const eventsReplayAtom = EnvoyosApiClient.mutation("events", "replay")
const webhooksReplayAtom = EnvoyosApiClient.mutation("webhooks", "replay")
const intelligenceBudgetAtom = EnvoyosApiClient.mutation("intelligence", "budget")
const notificationsSaveAtom = EnvoyosApiClient.mutation("notifications", "save")
const workspaceMaintenanceRebuildAtom = EnvoyosApiClient.mutation("workspaceMaintenance", "rebuild")

/**
 * Invalidate active queries after a successful command.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fnUntraced(
  function*(
    get: Atom.FnContext,
    { row, action, key, value }: Change
  ): Effect.fn.Return<unknown, unknown> {
    const params = { id: String(row.id) }
    const revision = Number(row.revision)
    switch (action) {
      case "retry":
        return yield* get.setResult(executionRetryAtom, {
          reactivityKeys: queryKeys.runs.invalidate,
          params,
          payload: { key: "console:" + params.id + ":" + String(row.generation) }
        })
      case "cancel":
        return yield* get.setResult(executionCancelAtom, { reactivityKeys: queryKeys.runs.invalidate, params })
      case "approve":
      case "reject":
        return yield* get.setResult(EnvoyosApiClient.mutation("execution", action), {
          reactivityKeys: queryKeys.runs.invalidate,
          params,
          payload: { digest: String(row.digest) }
        })
      case "pause":
      case "resume":
        return yield* get.setResult(EnvoyosApiClient.mutation("schedules", action), {
          reactivityKeys: queryKeys.schedules.changed(params.id),
          params,
          payload: { revision }
        })
      case "trigger":
        return yield* get.setResult(schedulesTriggerAtom, {
          reactivityKeys: [...queryKeys.schedules.changed(params.id), ...queryKeys.runs.invalidate],
          params,
          payload: { key }
        })
      case "drain":
      case "enable":
        return yield* get.setResult(machinesDrainAtom, {
          reactivityKeys: queryKeys.machines.changed(params.id),
          params,
          payload: { draining: action === "drain" }
        })
      case "read":
        return yield* get.setResult(notificationsReadAtom, {
          reactivityKeys: queryKeys.notifications.changed(params.id),
          params
        })
      case "readAll":
        return yield* get.setResult(notificationsReadAllAtom, { reactivityKeys: queryKeys.notifications.invalidate })
      case "test":
      case "disconnect":
        return yield* get.setResult(EnvoyosApiClient.mutation("integrations", action), {
          reactivityKeys: queryKeys.connections.invalidate,
          params
        })
      case "reconnect": {
        const consent = yield* get.setResult(reconnectGoogleAtom, {
          payload: { label: String(row.label), reconnect: params.id, operations: value.trim().split(/[,\s]+/) }
        })
        const url = yield* Effect.try(() => new URL(consent.url))
        if (url.origin !== "https://accounts.google.com") return yield* Effect.fail("Invalid Google consent origin")

        return { url: url.href }
      }
      case "unbind":
        return yield* get.setResult(integrationsRevokeAtom, {
          reactivityKeys: queryKeys.connections.invalidate,
          params,
          payload: { revision }
        })
      case "remove":
      case "confirm":
      case "reset":
      case "revoke":
      case "unpublish":
        return yield* get.setResult(dashboardChangeAccessAtom, {
          reactivityKeys: queryKeys.inventory.invalidate,
          params,
          payload: { action: action === "remove" ? "cancel" : action }
        })
      case "acknowledge":
      case "resolve":
        return yield* get.setResult(EnvoyosApiClient.mutation("telemetry", action), {
          reactivityKeys: queryKeys.telemetry.invalidate,
          params
        })
      case "silence":
        return yield* get.setResult(telemetrySilenceAtom, {
          reactivityKeys: queryKeys.telemetry.invalidate,
          params,
          payload: { minutes: 60 }
        })
      case "stop":
        return yield* get.setResult(agentsCancelAtom, {
          reactivityKeys: [...queryKeys.intelligence.changed(params.id), ...queryKeys.runs.invalidate],
          params
        })
      case "close":
        return yield* get.setResult(mcpCloseAtom, { reactivityKeys: queryKeys.intelligence.invalidate, params })
      case "disable":
        return yield* get.setResult(notificationsDisableAtom, {
          reactivityKeys: queryKeys.notifications.invalidate,
          params
        })
      case "previewReplay":
        return yield* get.setResult(eventsReplayAtom, {
          params,
          payload: { preview: true, reason: value, action: "retry" }
        })
      case "replay":
        return yield* get.setResult(eventsReplayAtom, {
          reactivityKeys: [...queryKeys.events.changed(params.id), ...queryKeys.runs.invalidate],
          params,
          payload: { preview: false, reason: value, action: "retry" }
        })
      case "redeliver":
        return yield* get.setResult(webhooksReplayAtom, {
          reactivityKeys: queryKeys.webhooks.invalidate,
          params,
          payload: { action: "retry" }
        })
      case "budget":
        return yield* get.setResult(intelligenceBudgetAtom, {
          reactivityKeys: queryKeys.intelligence.invalidate,
          payload: { limit: Number(value), period: "month" }
        })
      case "quiet":
      case "clear": {
        const [start, end] = value.split("-").map(Number)
        return yield* get.setResult(notificationsSaveAtom, {
          reactivityKeys: queryKeys.notifications.invalidate,
          payload: {
            app: "*",
            category: "*",
            rule: action === "clear"
              ? null
              : {
                channels: ["email", "telegram", "push"],
                urgentBypass: true,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                quiet: { start: start!, end: end! }
              }
          }
        })
      }
      case "rebuild":
        return yield* get.setResult(workspaceMaintenanceRebuildAtom, {
          reactivityKeys: queryKeys.inventory.invalidate,
          payload: { model: row.value === "fixture-v1" ? "fixture-v1" : "fixture-v2", steps: 20 }
        })
    }
  }
)
