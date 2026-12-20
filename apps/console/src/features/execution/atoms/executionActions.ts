/**
 * Runs, approvals, schedules and machines.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Change } from "@envoyos/protocol/Automation"
import { DeviceId, RunId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"

import { journalResolution, workerPolicy } from "@envoyos/protocol/Workflows"

import type { Operation } from "../../../atoms/operation.ts"

const changeRule = EnvoyosApiClient.mutation("events", "changeRule")

const updatePolicy = EnvoyosApiClient.mutation("execution", "policy")

const resolveJournal = EnvoyosApiClient.mutation("execution", "resolveJournal")

const runParams = Schema.decodeUnknownEffect(Schema.Struct({ id: RunId }))

const machineParams = Schema.decodeUnknownEffect(Schema.Struct({ id: DeviceId }))

const recover = (decision: typeof journalResolution.Type["decision"]): Operation => ({ params, row }, get) =>
  Effect.all([
    Schema.decodeUnknownEffect(journalResolution)({ generation: row.generation, decision }),
    runParams(params)
  ]).pipe(
    Effect.flatMap(([payload, params]) =>
      get.setResult(resolveJournal, { params, payload, reactivityKeys: queryKeys.runs.changed(params.id) })
    )
  )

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
  workerPolicy: ({ row, params }, get) =>
    Schema.decodeUnknownEffect(Schema.Struct(workerPolicy))(row).pipe(
      Effect.flatMap((payload) =>
        get.setResult(updatePolicy, { params, payload, reactivityKeys: queryKeys.runs.invalidate })
      )
    ),
  changeRule: ({ row }, get) =>
    Schema.decodeUnknownEffect(Change)(row).pipe(
      Effect.flatMap((payload) => get.setResult(changeRule, { payload, reactivityKeys: queryKeys.events.invalidate }))
    ),
  retryStep: recover("retry"),
  confirmStep: recover("confirm"),
  cancelWorkflow: recover("cancel"),
  retry: ({ params, row }, get) =>
    Effect.flatMap(runParams(params), (params) =>
      get.setResult(executionRetryAtom, {
        reactivityKeys: queryKeys.runs.invalidate,
        params,
        payload: { key: "console:" + params.id + ":" + String(row.generation) }
      })),

  cancel: ({ params }, get) =>
    Effect.flatMap(
      runParams(params),
      (params) => get.setResult(executionCancelAtom, { reactivityKeys: queryKeys.runs.invalidate, params })
    ),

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

  drain: ({ params }, get) =>
    Effect.flatMap(machineParams(params), (params) =>
      get.setResult(machinesDrainAtom, {
        reactivityKeys: queryKeys.machines.changed(params.id),
        params,
        payload: { draining: true }
      })),

  enable: ({ params }, get) =>
    Effect.flatMap(machineParams(params), (params) =>
      get.setResult(machinesDrainAtom, {
        reactivityKeys: queryKeys.machines.changed(params.id),
        params,
        payload: { draining: false }
      }))
} satisfies Record<string, Operation>
