/**
 * Per-application storage, background schedules and capability blocks.
 * @stability unstable
 * @since 0.0.1
 */
import type { CapabilityControl } from "@envoyos/api/Workspace"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import type { Workload } from "../model/workload.ts"

// One request serves every app's workloads, so each app's family entry reads the same snapshot.
const allWorkloadsAtom = EnvoyosApiClient.query("workspaceMaintenance", "workloads", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})

/**
 * The workloads of one app, keyed by its policy ID. `undefined` means the server reports none for this app.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const workloadAtom = Atom.family((app: string) =>
  Atom.mapResult(allWorkloadsAtom, (rows): Workload | undefined => rows.find((row) => row.app === app))
)

/**
 * The quota change one app's storage dialog submits. `previous` is the limit the owner saw, so a concurrent change
 * fails with `Conflict`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface QuotaChange {
  readonly previous: number
  readonly limit: number
}

/**
 * Set one app's storage limit, in bytes.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const setQuota = Atom.family((app: string) =>
  EnvoyosApiClient.runtime.fn<QuotaChange>()(
    Effect.fnUntraced(function*(change) {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.quota({ payload: { app, ...change } }).pipe(
        endpointWrite([...queryKeys.platform.changed(app), ...queryKeys.storage.changed(app)])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * The pause or resume one schedule button submits. `revision` is the schedule revision the owner saw.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ScheduleChange {
  readonly id: string
  readonly revision: number
  readonly paused: boolean
}

/**
 * Pause or resume one of an app's schedules. The app's schedule buttons share this entry, so only one change runs at
 * a time.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const setSchedule = Atom.family((app: string) =>
  EnvoyosApiClient.runtime.fn<ScheduleChange>()(
    Effect.fnUntraced(function*(change) {
      const client = yield* EnvoyosApiClient

      return yield* client.workspaceMaintenance.schedule({ payload: { app, ...change } }).pipe(
        endpointWrite([...queryKeys.platform.changed(app), ...queryKeys.schedules.changed(change.id)])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Block or allow one capability of an app. A declared endpoint failure, such as `FreshSignInRequired`, stays typed.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const setCapability = Atom.family((app: string) =>
  EnvoyosApiClient.runtime.fn<Omit<typeof CapabilityControl.Type, "app">>()(
    Effect.fnUntraced(function*(change) {
      const client = yield* EnvoyosApiClient

      // The apps switch blocks links on both sides, so every app's link list may change.
      const platform = change.capability === "apps" ? queryKeys.platform.invalidate : queryKeys.platform.changed(app)

      return yield* client.workspaceMaintenance.capability({ payload: { app, ...change } }).pipe(
        endpointWrite([...platform, ...queryKeys.storage.changed(app)])
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)
