/**
 * Runs, approvals, schedules and machines.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const executionRetryAtom = EnvoyosApiClient.mutation("execution", "retry")

const executionCancelAtom = EnvoyosApiClient.mutation("execution", "cancel")

const schedulesTriggerAtom = EnvoyosApiClient.mutation("schedules", "trigger")

const machinesDrainAtom = EnvoyosApiClient.mutation("machines", "drain")

const executionApproveAtom = EnvoyosApiClient.mutation("execution", "approve")

const executionRejectAtom = EnvoyosApiClient.mutation("execution", "reject")

const schedulesPauseAtom = EnvoyosApiClient.mutation("schedules", "pause")

const schedulesResumeAtom = EnvoyosApiClient.mutation("schedules", "resume")

/**
 * Runs, approvals, schedules and machines for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const executionCommands = {
  retry: ({ params, row }, get) => get.setResult(executionRetryAtom, {
    reactivityKeys: queryKeys.runs.invalidate,
    params,
    payload: { key: "console:" + params.id + ":" + String(row.generation) }
  }),

  cancel: ({ params }, get) =>
    get.setResult(executionCancelAtom, { reactivityKeys: queryKeys.runs.invalidate, params }),

  approve: ({ params, row }, get) => get.setResult(executionApproveAtom, {
    reactivityKeys: queryKeys.runs.invalidate,
    params,
    payload: { digest: String(row.digest) }
  }),

  reject: ({ params, row }, get) => get.setResult(executionRejectAtom, {
    reactivityKeys: queryKeys.runs.invalidate,
    params,
    payload: { digest: String(row.digest) }
  }),

  pause: ({ params, row }, get) => get.setResult(schedulesPauseAtom, {
    reactivityKeys: queryKeys.schedules.changed(params.id),
    params,
    payload: { revision: Number(row.revision) }
  }),

  resume: ({ params, row }, get) => get.setResult(schedulesResumeAtom, {
    reactivityKeys: queryKeys.schedules.changed(params.id),
    params,
    payload: { revision: Number(row.revision) }
  }),

  trigger: ({ params, key }, get) => get.setResult(schedulesTriggerAtom, {
    reactivityKeys: [...queryKeys.schedules.changed(params.id), ...queryKeys.runs.invalidate],
    params,
    payload: { key }
  }),

  drain: ({ params }, get) => get.setResult(machinesDrainAtom, {
    reactivityKeys: queryKeys.machines.changed(params.id),
    params,
    payload: { draining: true }
  }),

  enable: ({ params }, get) => get.setResult(machinesDrainAtom, {
    reactivityKeys: queryKeys.machines.changed(params.id),
    params,
    payload: { draining: false }
  })
} satisfies Record<string, Operation>
