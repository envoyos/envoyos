/**
 * Paired worker machines: the list, one machine's attempts, and draining.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Missing } from "@envoyos/sdk/Errors"
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { HttpClientError } from "effect/http"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Machine, MachineInspection } from "../model/machine.ts"

/**
 * Every machine paired to the owner, ordered by label.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const machinesAtom = Atom.mapResult(
  EnvoyosApiClient.query("machines", "list", {
    query: {},
    reactivityKeys: queryKeys.machines.list,
    timeToLive: "1 minute"
  }),
  (rows): ReadonlyArray<Machine> => rows
)

const decodeDevice = Schema.decodeUnknownEffect(DeviceId)

/**
 * One machine with its latest 30 attempts. An ID that is not a machine ID fails with `Missing`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const machineAtom = Atom.family((id: string) =>
  EnvoyosApiClient.runtime.factory.withReactivity(queryKeys.machines.detail(id))(
    EnvoyosApiClient.runtime.atom(
      Effect.gen(function*() {
        const device = yield* decodeDevice(id).pipe(Effect.mapError(() => new Missing()))
        const client = yield* EnvoyosApiClient

        // Same policy as `EnvoyosApiClient.query`: transport and decode failures are defects.
        const machine: MachineInspection = yield* client.machines.inspect({ params: { id: device } }).pipe(
          Effect.catchIf(
            (error) => HttpClientError.isHttpClientError(error) || Schema.isSchemaError(error),
            Effect.die
          )
        )

        return machine
      })
    )
  ).pipe(Atom.setIdleTTL("1 minute"))
)

/**
 * The machines of one app, for its overview.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationMachinesAtom = Atom.family((app: string) =>
  Atom.mapResult(
    EnvoyosApiClient.query("machines", "list", {
      query: { app },
      reactivityKeys: queryKeys.machines.list,
      timeToLive: "1 minute"
    }),
    (rows): ReadonlyArray<Machine> => rows
  )
)

/**
 * Drain one machine, or return it to service. A draining machine finishes its current jobs and takes no new ones.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const drainMachine = Atom.family((id: DeviceId) =>
  EnvoyosApiClient.runtime.fn<{ readonly draining: boolean }>()(
    Effect.fnUntraced(function*(payload) {
      const client = yield* EnvoyosApiClient

      return yield* client.machines.drain({ params: { id }, payload }).pipe(
        endpointWrite(queryKeys.machines.changed(id))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
