/**
 * The platform release's actions: the owner's release changes and the states the panel puts the release in.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { ReleaseAction } from "@envoyos/protocol/Installation"
import { Conflict } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { digestOf } from "../world/host.ts"
import { releases } from "../world/platform.ts"
import type { World } from "../world/World.ts"
import { withPlatform } from "./installations.ts"

// The release lives under the settings resource, which refreshes the installation query.
const settingsEvent: Store.Event = { resource: "settings", id: "installation", name: "settings.changed" }

/**
 * Check, apply, schedule, cancel or roll back a platform release, as `workspaceMaintenance.requestChange` does. With
 * the update fault armed, an apply fails its checks and the installed version stays.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeRelease = Store.defineAction(
  "platform.release",
  (world: World, request: typeof ReleaseAction.Type) => {
    const current = world.platform.installation
    if (!current || current.pending) return Result.fail(new Conflict({}))
    // The host applies only the exact signed release the owner reviewed.
    const expected = request.action === "rollback" ? current.rollback?.approval : current.approval
    if (
      (request.action === "apply" || request.action === "schedule" || request.action === "rollback") &&
      request.approval !== expected
    ) return Result.fail(new Conflict({}))

    const next = ((): typeof current => {
      switch (request.action) {
        case "check":
          return { ...current, checkedAt: world.now, result: null }
        case "schedule":
          return {
            ...current,
            scheduled: { version: request.version, zone: request.zone, hour: request.hour, paused: false }
          }
        case "cancel":
          return { ...current, scheduled: null }
        case "apply":
          if (world.platform.faults.update) {
            return { ...current, result: "Update to " + request.version + " failed its health check. Rolled back." }
          }

          return {
            ...current,
            version: request.version,
            available: null,
            scheduled: null,
            result: "Updated to " + request.version + ".",
            rollback: { version: current.version, approval: digestOf("platform@" + current.version), compatible: true }
          }
        case "rollback": {
          const { rollback: _used, ...rest } = current
          return {
            ...rest,
            version: request.version,
            available: current.version,
            result: "Rolled back to " + request.version + "."
          }
        }
      }
    })()

    return Store.change(withPlatform(world, { installation: next }), settingsEvent)
  }
)

/**
 * The platform release states the panel offers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ReleaseState = "current" | "available" | "scheduled" | "pending" | "failing" | "unmanaged"

/**
 * Put the platform release into `state`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setReleaseState = Store.defineAction("platform.releaseState", (world: World, state: ReleaseState) => {
  if (state === "unmanaged") return Store.change(withPlatform(world, { installation: null }), settingsEvent)

  const current = world.platform.installation ?? {
    version: releases.previous,
    channel: "stable" as const,
    mode: "notify" as const,
    checkedAt: world.now,
    result: null,
    available: null,
    pending: false
  }
  const offer = {
    available: releases.next,
    approval: digestOf("platform@" + releases.next),
    notes: "Improves recovery checks and search indexing.",
    migrations: 2
  }
  const base = { ...current, pending: false, scheduled: null, result: null, checkedAt: world.now }
  const installation = {
    current: { ...base, available: null },
    available: { ...base, ...offer },
    scheduled: { ...base, ...offer, scheduled: { version: releases.next, zone: "UTC", hour: 3, paused: false } },
    pending: { ...base, ...offer, pending: true, progress: "Downloading " + releases.next + "." },
    failing: { ...base, ...offer, result: "Update to " + releases.next + " failed its health check. Rolled back." }
  }[state]

  return Store.change(withPlatform(world, { installation }), settingsEvent)
})
