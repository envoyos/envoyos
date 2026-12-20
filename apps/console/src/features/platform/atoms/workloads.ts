/**
 * Per-application storage and background schedules.
 * @stability unstable
 * @since 0.0.1
 */
import { CapabilityControl } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"

import type { Projection } from "../../../atoms/context.ts"
import type { Operation } from "../../../atoms/operation.ts"

const workloads = EnvoyosApiClient.query("workspaceMaintenance", "workloads", {
  reactivityKeys: queryKeys.platform.list
})

const quota = EnvoyosApiClient.mutation("workspaceMaintenance", "quota")

/**
 * Share the same snapshot across app details.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationWorkloads: Projection = (_, get) => get.result(workloads)

/**
 * Compare the last observed quota before applying an edit.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const setQuota: Operation = ({ row }, get) => get.setResult(quota, {
  reactivityKeys: [...queryKeys.platform.invalidate, ...queryKeys.inventory.invalidate],
  payload: { app: String(row.app), previous: Number(row.previous), limit: Number(row.limit) }
})

const schedule = EnvoyosApiClient.mutation("workspaceMaintenance", "schedule")

/** @internal */
export const setSchedule: Operation = ({ row }, get) => get.setResult(schedule, {
  reactivityKeys: queryKeys.platform.invalidate,
  payload: {
    app: String(row.app),
    id: String(row.id),
    revision: Number(row.revision),
    paused: Boolean(row.paused)
  }
})

const capability = EnvoyosApiClient.mutation("workspaceMaintenance", "capability")

/** @internal */
export const setCapability: Operation = Effect.fnUntraced(function*({ row }, get) {
  const payload = yield* Schema.decodeUnknownEffect(CapabilityControl)(row)

  return yield* get.setResult(capability, {
    reactivityKeys: [...queryKeys.platform.invalidate, ...queryKeys.inventory.invalidate],
    payload
  })
})
