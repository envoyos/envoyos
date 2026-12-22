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
import { previewQuery, type PreviewSource, previewView, previewWrite } from "../../../atoms/preview.ts"
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { policyId } from "../model/application.ts"
import { Machine, MachineInspection } from "../model/machine.ts"
import { applicationsAtom } from "./applications.ts"

// Preview fixtures name a machine `name`, as the legacy list showed it.
const previewMachines = (preview: PreviewSource, get: Atom.AtomContext) =>
  preview.list(previewView("machines"), get).pipe(
    Effect.flatMap((rows) =>
      Schema.decodeUnknownEffect(Schema.Array(Machine))(rows.map((row: DisplayRecord) => ({
        label: row.name,
        expires: null,
        revoked: false,
        draining: false,
        ...row
      })))
    )
  )

/**
 * Every machine paired to the owner, ordered by label.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const machinesAtom = previewQuery(
  Atom.mapResult(
    EnvoyosApiClient.query("machines", "list", {
      query: {},
      reactivityKeys: queryKeys.machines.list,
      timeToLive: "1 minute"
    }),
    (rows): ReadonlyArray<Machine> => rows
  ),
  previewMachines
)

const decodeDevice = Schema.decodeUnknownEffect(DeviceId)

/**
 * One machine with its latest 30 attempts. An ID that is not a machine ID fails with `Missing`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const machineAtom = Atom.family((id: string) =>
  previewQuery(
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
    ).pipe(Atom.setIdleTTL("1 minute")),
    (preview, get) =>
      Effect.gen(function*() {
        const machines = yield* previewMachines(preview, get)
        const machine = machines.find((row) => row.id === id)
        if (!machine) return yield* new Missing()

        const attempts = yield* preview.detail(previewView("machines", id), get)

        return yield* Schema.decodeUnknownEffect(MachineInspection)({ ...machine, attempts })
      })
  )
)

/**
 * The machines of one app, for its overview.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationMachinesAtom = Atom.family((app: string) =>
  previewQuery(
    Atom.mapResult(
      EnvoyosApiClient.query("machines", "list", {
        query: { app },
        reactivityKeys: queryKeys.machines.list,
        timeToLive: "1 minute"
      }),
      (rows): ReadonlyArray<Machine> => rows
    ),
    // Preview fixtures name installed apps by slug, while the live API names them by installation ID.
    (preview, get) =>
      Effect.all([previewMachines(preview, get), get.result(applicationsAtom)]).pipe(
        Effect.map(([rows, apps]) => {
          const slug = apps.find((row) => policyId(row) === app)?.id ?? app
          return rows.filter((row) => row.app === app || row.app === slug)
        })
      )
  )
)

/**
 * Drain one machine, or return it to service. A draining machine finishes its current jobs and takes no new ones.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const drainMachine = Atom.family((id: DeviceId) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly draining: boolean }>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        return yield* client.machines.drain({ params: { id }, payload }).pipe(
          endpointWrite(queryKeys.machines.changed(id))
        )
      })
    ),
    ({ draining }, preview, get) =>
      preview.write(draining ? "drain" : "enable")({ row: { id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.as({ id }),
        Effect.tap(() =>
          Effect.sync(() => {
            get.refresh(machinesAtom)
            get.refresh(machineAtom(id))
          })
        )
      )
  ).pipe(Atom.setIdleTTL(0))
)
