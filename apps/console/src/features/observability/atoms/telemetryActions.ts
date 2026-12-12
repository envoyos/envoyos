/**
 * Incident response.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"

import type { Operation } from "../../../atoms/operation.ts"

const telemetrySilenceAtom = EnvoyosApiClient.mutation("telemetry", "silence")

const telemetryAcknowledgeAtom = EnvoyosApiClient.mutation("telemetry", "acknowledge")

const telemetryResolveAtom = EnvoyosApiClient.mutation("telemetry", "resolve")

/**
 * Incident response for the current grant.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const telemetryCommands = {
  acknowledge: ({ params }, get) => get.setResult(telemetryAcknowledgeAtom, {
    reactivityKeys: queryKeys.telemetry.invalidate,
    params
  }),

  resolve: ({ params }, get) => get.setResult(telemetryResolveAtom, {
    reactivityKeys: queryKeys.telemetry.invalidate,
    params
  }),

  silence: ({ params }, get) => get.setResult(telemetrySilenceAtom, {
    reactivityKeys: queryKeys.telemetry.invalidate,
    params,
    payload: { minutes: 60 }
  })
} satisfies Record<string, Operation>
