/**
 * Worker machine actions: pair, drain, revoke, configure, and take a machine online or offline.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Missing } from "@envoyos/sdk/Errors"
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import type { Machine } from "../world/platform.ts"
import type { World } from "../world/World.ts"
import { withPlatform } from "./installations.ts"

const machineEvent = (id: string, name: string): Store.Event => ({ resource: "machine", id, name })

const withMachine = (world: World, id: string, update: (machine: Machine) => Machine) =>
  world.platform.machines.some((machine) => machine.id === id)
    ? Store.change(
      withPlatform(world, {
        machines: world.platform.machines.map((machine) => machine.id === id ? update(machine) : machine)
      }),
      machineEvent(id, "changed")
    )
    : Result.fail(new Missing({}))

/**
 * Pair a new worker machine for `app`. Revoked machines stay listed, so the count names the next id.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const pairMachine = Store.defineAction("platform.pairMachine", (world: World, app: string, label: string) => {
  const id = DeviceId.make(previewId("machine", 100 + world.platform.machines.length))
  const machine: Machine = {
    id,
    app,
    label,
    expires: null,
    revoked: false,
    heartbeat: world.now,
    online: true,
    advertised: 2,
    capacity: 2,
    capabilities: ["image.checksum"],
    draining: false,
    attempts: []
  }

  return Store.change(
    withPlatform(world, { machines: [...world.platform.machines, machine] }),
    machineEvent(id, "paired")
  )
})

/**
 * Drain a machine or return it to service.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const drainMachine = Store.defineAction(
  "platform.drainMachine",
  (world: World, id: string, draining: boolean) => withMachine(world, id, (machine) => ({ ...machine, draining }))
)

/**
 * Revoke a machine's worker credential.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revokeMachine = Store.defineAction(
  "platform.revokeMachine",
  (world: World, id: string) =>
    withMachine(world, id, (machine) => ({ ...machine, revoked: true, online: false, advertised: 0 }))
)

/**
 * Set a machine's capabilities and capacity.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const configureMachine = Store.defineAction(
  "platform.configureMachine",
  (world: World, id: string, capabilities: ReadonlyArray<string>, capacity: number) =>
    withMachine(world, id, (machine) => ({ ...machine, capabilities, capacity }))
)

/**
 * Bring a machine online or take it offline.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setMachineOnline = Store.defineAction(
  "platform.machineOnline",
  (world: World, id: string, online: boolean) =>
    withMachine(world, id, (machine) => ({
      ...machine,
      online,
      heartbeat: online ? world.now : machine.heartbeat,
      advertised: online ? machine.capacity : 0
    }))
)
