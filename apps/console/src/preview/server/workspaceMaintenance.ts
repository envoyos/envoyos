/**
 * The `workspaceMaintenance` group: installation settings, workloads, cache, search and retention. Reads answer from the world through `workspaceMaintenanceFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { workspaceMaintenance } from "@envoyos/api/Workspace"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { activateModel, addModel, changeRetention, rebuildSearch, retryModel, setQuota } from "../actions/data.ts"
import { blockCapability, pauseSchedule } from "../actions/platform.ts"
import { changeRelease } from "../actions/release.ts"
import type { World } from "../world/World.ts"
import { requireFresh } from "./session.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `workspaceMaintenance` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const workspaceMaintenanceFixtures = {
  workspaceMaintenance: {
    // Domain A: platform, settings and overview
    installation: (world) => world.platform.installation,
    infrastructure: (world) => world.platform.services,
    // An app's storage is its allocation in the data slice, so a quota change shows on both pages.
    workloads: (world) =>
      world.platform.workloads.map((workload) => {
        const allocation = world.data.allocations.find((each) => each.id === workload.app)

        return allocation
          ? {
            ...workload,
            storage: { stored: allocation.bytes, reserved: allocation.reserved, limit: allocation.limit }
          }
          : workload
      }),
    // Domain B: execution, activity, access and data
    cache: (world) => world.data.cache,
    status: (world) => world.data.search,
    models: (world) => world.data.models,
    retention: (world) => world.data.retention
  }
} satisfies Testing.Fixtures<typeof workspaceMaintenance, World>

/**
 * The `workspaceMaintenance` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const workspaceMaintenanceGroup = HttpApiBuilder.group(
  EnvoyosApi,
  "workspaceMaintenance",
  (handlers) =>
    handlers.handleAll({
      // Domain A: platform, settings and overview
      installation: () => Effect.map(world, workspaceMaintenanceFixtures.workspaceMaintenance.installation),
      requestChange: Effect.fnUntraced(function*({ payload }) {
        // As production: check and cancel never move the running release, so they need no recent sign-in.
        if (payload.action !== "check" && payload.action !== "cancel") yield* requireFresh

        return yield* written((yield* Store.act(changeRelease, payload)).platform.installation)
      }),
      infrastructure: () => Effect.map(world, workspaceMaintenanceFixtures.workspaceMaintenance.infrastructure),
      workloads: () => Effect.map(world, workspaceMaintenanceFixtures.workspaceMaintenance.workloads),
      capability: Effect.fnUntraced(function*({ payload }) {
        yield* Store.act(blockCapability, payload.app, payload.capability, payload.blocked)

        return payload
      }),
      schedule: Effect.fnUntraced(function*({ payload }) {
        const next = yield* Store.act(pauseSchedule, payload.app, payload.id, payload.revision, payload.paused)
        const workload = next.platform.workloads.find((item) => item.app === payload.app)
        const schedule = yield* written(workload?.schedules.find((item) => item.id === payload.id))

        return { app: payload.app, id: schedule.id, revision: schedule.revision, paused: schedule.paused }
      }),

      // Domain B: execution, activity, access and data
      quota: Effect.fnUntraced(function*({ payload }) {
        const next = yield* Store.act(setQuota, payload.app, payload.limit, payload.previous)
        const allocation = yield* written(
          next.data.allocations.find((each) => each.id === payload.app || each.app === payload.app)
        )

        return { stored: allocation.bytes, reserved: allocation.reserved, limit: allocation.limit }
      }),
      cache: () => Effect.map(world, workspaceMaintenanceFixtures.workspaceMaintenance.cache),
      status: () => Effect.map(world, workspaceMaintenanceFixtures.workspaceMaintenance.status),
      rebuild: Effect.fnUntraced(function*() {
        return (yield* Store.act(rebuildSearch)).data.search.rebuilds[0]
      }),
      models: () => Effect.map(world, workspaceMaintenanceFixtures.workspaceMaintenance.models),
      addModel: Effect.fnUntraced(function*({ payload }) {
        return (yield* Store.act(addModel, payload.privacy)).data.models
      }),
      activateModel: Effect.fnUntraced(function*({ payload }) {
        return (yield* Store.act(activateModel, payload.key)).data.models
      }),
      retryModel: Effect.fnUntraced(function*({ payload }) {
        return (yield* Store.act(retryModel, payload.key)).data.models
      }),
      retention: () => Effect.map(world, workspaceMaintenanceFixtures.workspaceMaintenance.retention),
      changeRetention: Effect.fnUntraced(function*({ payload }) {
        const next = yield* Store.act(changeRetention, payload.revision, payload.policy)

        return { revision: next.data.retention.revision }
      })
    })
)
