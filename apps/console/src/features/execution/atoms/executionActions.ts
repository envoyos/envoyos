/**
 * Machine drain and resume, the legacy commands left after execution moved to its own atoms. Platform owns them next.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"

import type { Operation } from "../../../atoms/operation.ts"

const machineParams = Schema.decodeUnknownEffect(Schema.Struct({ id: DeviceId }))

const machinesDrainAtom = EnvoyosApiClient.mutation("machines", "drain")

/**
 * Drain or resume a machine for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const executionCommands = {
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
