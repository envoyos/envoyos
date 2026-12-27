/**
 * The platform domain's actions: pure transitions over the world, named `platform.<verb>`. Write handlers and the
 * panel use the same ones, so both replay after a reload.
 * @stability unstable
 * @since 0.0.1
 */
import type { Change as InstallationChange, LinkChange } from "@envoyos/api/Installations"
import * as Store from "@envoyos/preview/Store"
import type { Request } from "@envoyos/protocol/Agent"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { candidateOf, digestOf, hostOf } from "../world/host.ts"
import type { PlatformFaults } from "../world/platform.ts"
import type { World } from "../world/World.ts"
import { addDomain, setDomainStage, stepDomain } from "./domains.ts"
import { hostRequest } from "./host.ts"
import {
  appEvent,
  change,
  changeLink,
  findApp,
  install,
  nextReceipt,
  rollback,
  uninstall,
  update,
  withHost,
  withManaged,
  withPlatform
} from "./installations.ts"
import { configureMachine, drainMachine, pairMachine, revokeMachine, setMachineOnline } from "./machines.ts"
import { changeRelease, setReleaseState } from "./release.ts"

/**
 * Install a catalog app without the host review.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const installApp = Store.defineAction(
  "platform.install",
  (world: World, slug: string) => install(world, slug)
)

/**
 * Apply the waiting update of an installation.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const updateApp = Store.defineAction("platform.update", (world: World, id: string) => update(world, id))

/**
 * Roll an installation back to the version before its last update.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const rollbackApp = Store.defineAction("platform.rollback", rollback)

/**
 * Uninstall an app.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const uninstallApp = Store.defineAction("platform.uninstall", uninstall)

/**
 * The owner's revision-checked change of one link between apps, as `installations.changeAppLink` sends it.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeAppLink = Store.defineAction(
  "platform.changeLink",
  (world: World, id: string, link: string, request: typeof LinkChange.Type) => changeLink(world, id, link, request)
)

/**
 * The owner's revision-checked change of an installation, as `installations.change` sends it.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeApp = Store.defineAction(
  "platform.change",
  (world: World, id: string, request: typeof InstallationChange.Type) => change(world, id, request)
)

const regrant = (world: World, id: string, capability: string, granted: boolean) =>
  Result.flatMap(findApp(world, id), (app) =>
    change(world, id, {
      action: "grants",
      revision: app.revision,
      grants: granted
        ? [...new Set([...app.grants, capability])]
        : app.grants.filter((grant) => grant !== capability)
    }))

/**
 * Grant one capability to an installation.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const grantCapability = Store.defineAction(
  "platform.grant",
  (world: World, id: string, capability: string) => regrant(world, id, capability, true)
)

/**
 * Revoke one capability from an installation.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revokeCapability = Store.defineAction(
  "platform.revoke",
  (world: World, id: string, capability: string) => regrant(world, id, capability, false)
)

/**
 * The states the panel puts an app in.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AppState = "running" | "unhealthy" | "sleeping" | "paused" | "disabled" | "updating" | "failed"

/**
 * Put an installed app into `state` on the host and in the installation list.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setAppState = Store.defineAction(
  "platform.appState",
  (world: World, id: string, state: AppState) =>
    Result.map(findApp(world, id), (app) => {
      const healthy = state === "running" || state === "sleeping" || state === "updating"
      const status = state === "failed"
        ? "failed" as const
        : state === "disabled"
        ? "disabled" as const
        : "active" as const
      const listed = withPlatform(world, {
        installed: world.platform.installed.map((item) =>
          item.id === id ? { ...item, healthy, status, canEnable: status === "disabled" } : item
        )
      })
      const hosted = withManaged(listed, id, (item) => ({
        ...item,
        healthy,
        running: state === "running" || state === "unhealthy" || state === "updating",
        paused: state === "paused",
        sleeping: state === "sleeping",
        status
      }))
      // An updating app shows its update as a request the host is still running.
      const next = state !== "updating" ? hosted : withHost(hosted, (host) => ({
        ...host,
        history: [{
          id: previewId("receipt", nextReceipt(host)),
          owner: OwnerId.make(world.cast.owner.id),
          at: world.now,
          action: "update",
          message: "Updating " + app.name + ".",
          phase: "running" as const,
          claimed: false
        }, ...host.history]
      }))

      return { world: next, events: [appEvent(id, state)] }
    })
)

/**
 * Offer or withdraw an update for an installed app.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setUpdateAvailable = Store.defineAction(
  "platform.updateAvailable",
  (world: World, id: string, available: boolean) => {
    const managed = world.platform.host?.managed.find((app) => app.id === id)
    const updates = world.platform.host?.updates

    if (!managed || !updates) return Result.fail(new Missing({}))

    const items = updates.items.filter((item) => item.id !== id)
    const next = available ? [...items, candidateOf(managed)] : items

    return Store.change(
      withHost(world, (host) => ({
        ...host,
        updates: { ...updates, items: next, approval: digestOf(next.map((item) => item.digest).join()) }
      })),
      appEvent(id, "updateAvailable")
    )
  }
)

/**
 * Send one request to the host, as `installations.submit` does. `id` is the receipt id the endpoint answers.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const submitHostRequest = Store.defineAction(
  "platform.hostRequest",
  (world: World, id: string, request: typeof Request.Type) => hostRequest(world, id, request)
)

/**
 * The host states the panel offers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type HostState = "online" | "degraded" | "offline" | "absent"

/**
 * Put the host into `state`. `degraded` reports inspection errors and an unhealthy app, `offline` stops the host
 * answering, and `absent` is a server without a host agent.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setHostState = Store.defineAction("platform.hostState", (world: World, state: HostState) => {
  if (state === "absent") return Store.change(withPlatform(world, { host: null }))

  const present = world.platform.host ? world : withPlatform(world, { host: hostOf(world.cast, world.now) })
  const next = withHost(present, (host) => {
    const { inspectionErrors: _errors, ...rest } = host
    const base = { ...rest, offline: state === "offline", at: state === "offline" ? world.now - 300_000 : world.now }

    if (state !== "degraded") return base

    return {
      ...base,
      inspectionErrors: ["Docker did not answer within 5 seconds.", "Disk usage is above 90%."],
      managed: host.managed.map((app, index) => index === 0 ? { ...app, healthy: false, status: "unhealthy" } : app)
    }
  })

  // Host changes reach no live resource, so the store sends a refresh.
  return Store.change(next)
})

/**
 * Arm or clear one failure.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setFault = Store.defineAction(
  "platform.fault",
  (world: World, fault: keyof PlatformFaults, armed: boolean) =>
    Store.change(withPlatform(world, { faults: { ...world.platform.faults, [fault]: armed } }))
)

const withWorkload = (
  world: World,
  app: string,
  update: (workload: World["platform"]["workloads"][number]) => World["platform"]["workloads"][number]
) =>
  world.platform.workloads.some((workload) => workload.app === app)
    ? Store.change(
      withPlatform(world, {
        workloads: world.platform.workloads.map((workload) => workload.app === app ? update(workload) : workload)
      }),
      appEvent(app, "workloadChanged")
    )
    : Result.fail(new Missing({}))

/**
 * Block or allow one capability for an app.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const blockCapability = Store.defineAction(
  "platform.capability",
  (world: World, app: string, capability: string, blocked: boolean) =>
    withWorkload(world, app, (workload) => ({
      ...workload,
      blocked: blocked
        ? [...new Set([...workload.blocked, capability])]
        : workload.blocked.filter((item) => item !== capability)
    }))
)

/**
 * Pause or resume an app's schedule. A stale revision fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const pauseSchedule = Store.defineAction(
  "platform.schedule",
  (
    world: World,
    app: string,
    id: string,
    revision: number,
    paused: boolean
  ): Result.Result<Store.Change<World>, Missing | Conflict> => {
    const schedule = world.platform.workloads.find((workload) => workload.app === app)?.schedules.find((item) =>
      item.id === id
    )
    if (!schedule) return Result.fail(new Missing({}))
    if (schedule.revision !== revision) return Result.fail(new Conflict({}))

    return withWorkload(world, app, (workload) => ({
      ...workload,
      schedules: workload.schedules.map((item) =>
        item.id === id
          ? { ...item, paused, revision: item.revision + 1, nextRun: paused ? null : world.now + 600_000 }
          : item
      )
    }))
  }
)

/**
 * Every platform action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const platformActions: ReadonlyArray<Store.AnyAction<World>> = [
  installApp,
  updateApp,
  rollbackApp,
  uninstallApp,
  changeApp,
  changeAppLink,
  grantCapability,
  revokeCapability,
  setAppState,
  setUpdateAvailable,
  submitHostRequest,
  setHostState,
  setFault,
  addDomain,
  stepDomain,
  setDomainStage,
  changeRelease,
  setReleaseState,
  pairMachine,
  drainMachine,
  revokeMachine,
  configureMachine,
  setMachineOnline,
  blockCapability,
  pauseSchedule
]
