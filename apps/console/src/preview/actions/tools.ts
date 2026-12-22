/**
 * The connections domain's tool actions: requests through a binding and their approval, tool package releases,
 * saved flows and syncs. Named `connections.<verb>` like the rest of the domain.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Invalid, Missing, Reauthorize } from "@envoyos/sdk/Errors"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { type ConnectionsSlice, type Execution, packageOf, receiptOf } from "../world/connections.ts"
import { localId } from "../world/localIds.ts"
import { builtIn } from "../world/toolRuns.ts"
import type { World } from "../world/World.ts"
import { type JsonObject, next, type Outcome, replace, update } from "./connectionsChange.ts"

const minute = 60_000

// --- Tool requests ------------------------------------------------------------------------------------------------

/**
 * Run `operation` through a binding, as the owner's tool test or an app does. A write waits for approval; a read
 * completes at once. An account that needs consent fails `Reauthorize`, and a stale binding revision `Conflict`.
 * Sending the same `key` again answers the receipt it already made.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const runTool = Store.defineAction(
  "connections.runTool",
  (
    world: World,
    binding: string,
    revision: number,
    operation: string,
    input: JsonObject,
    key: string,
    source: string
  ): Outcome<Missing | Conflict | Invalid | Reauthorize> => {
    if (world.connections.executions.some((item) => item.key === key)) return Store.change(world)
    const grant = world.connections.bindings.find((item) => item.id === binding && item.active)
    if (!grant) return Result.fail(new Missing({}))
    if (grant.revision !== revision) return Result.fail(new Conflict({}))
    if (!grant.operations.includes(operation)) return Result.fail(new Invalid({ field: "operation" }))
    const account = world.connections.accounts.find((item) => item.id === grant.connection)
    if (account?.state !== "active") return Result.fail(new Reauthorize({ connection: grant.connection }))
    const approval = builtIn(operation)?.approval ??
      world.connections.imported.find((item) => item.name === operation)?.approval ?? false
    const id = previewId("execution", next(world))
    const receipt = receiptOf({
      id,
      binding: grant,
      operation,
      state: approval ? "pending" : "completed",
      source,
      at: world.now,
      trace: world.connections.sequence % 20,
      input,
      key
    })

    return Store.change(
      update(world, ({ executions, sequence }) => ({ executions: [receipt, ...executions], sequence: sequence + 1 })),
      { resource: "integration", id, name: approval ? "integration.pending" : "integration.completed" }
    )
  }
)

const setReceipt = (world: World, id: string, change: (receipt: Execution) => Execution, name: string) =>
  Store.change(
    update(world, ({ executions }) => ({ executions: replace(executions, id, change) })),
    { resource: "integration", id, name }
  )

/**
 * Decide a pending request: approve or reject it, or settle an unknown outcome as `confirmed` or `absent`. A digest
 * the owner did not review, or a request no longer waiting, fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const decideTool = Store.defineAction(
  "connections.decide",
  (
    world: World,
    id: string,
    digest: string,
    action: "approve" | "reject" | "confirmed" | "absent"
  ): Outcome<Missing | Conflict> => {
    const receipt = world.connections.executions.find((item) => item.id === id)
    if (!receipt) return Result.fail(new Missing({}))
    if (receipt.digest !== digest || (receipt.state !== "pending" && receipt.state !== "unknown")) {
      return Result.fail(new Conflict({}))
    }
    const state = { approve: "approved", reject: "rejected", confirmed: "completed", absent: "failed" }[action]

    return setReceipt(world, id, (item) => ({
      ...item,
      state,
      reason: action === "reject" ? "Rejected by the owner" : action === "absent" ? "Not delivered" : null,
      approvedBy: action === "approve" ? world.cast.owner.id as Execution["approvedBy"] : item.approvedBy,
      updated: world.now
    }), "integration." + state)
  }
)

/**
 * Send an approved request: it completes.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const resumeTool = Store.defineAction(
  "connections.resume",
  (world: World, id: string): Outcome<Missing | Conflict> => {
    const receipt = world.connections.executions.find((item) => item.id === id)
    if (!receipt) return Result.fail(new Missing({}))
    if (receipt.state !== "approved") return Result.fail(new Conflict({}))

    return setReceipt(
      world,
      id,
      (item) => ({ ...item, state: "completed", updated: world.now, attempts: item.attempts + 1 }),
      "integration.completed"
    )
  }
)

/**
 * Lose a request's outcome: the provider did not answer, so the owner must settle it.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const loseTool = Store.defineAction(
  "connections.lose",
  (world: World, id: string) =>
    world.connections.executions.some((item) => item.id === id)
      ? setReceipt(
        world,
        id,
        (item) => ({ ...item, state: "unknown", reason: "Provider timed out", updated: world.now }),
        "integration.unknown"
      )
      : Result.fail(new Missing({}))
)

// --- Tools and flows ----------------------------------------------------------------------------------------------

/**
 * Propose a new draft release of a tool package.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const proposeTools = Store.defineAction("connections.proposeTools", (world: World, slug: string) => {
  const id = localId("package", next(world))
  const version = 1 +
    Math.max(0, ...world.connections.packages.filter((item) => item.slug === slug).map((item) => item.version))

  return Store.change(
    update(world, ({ packages, sequence }) => ({
      packages: [packageOf(id, slug, version, "draft"), ...packages],
      sequence: sequence + 1
    }))
  )
})

/**
 * Activate a release, retiring the active one of the same package, or retire it. A digest the owner did not review
 * fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const publishTools = Store.defineAction(
  "connections.publishTools",
  (world: World, id: string, digest: string, action: "activate" | "retire"): Outcome<Missing | Conflict> => {
    const release = world.connections.packages.find((item) => item.id === id)
    if (!release) return Result.fail(new Missing({}))
    if (release.digest !== digest) return Result.fail(new Conflict({}))

    return Store.change(update(world, ({ packages }) => ({
      packages: packages.map((item) =>
        item.id === id
          ? { ...item, state: action === "activate" ? "active" as const : "retired" as const }
          : action === "activate" && item.slug === release.slug && item.state === "active"
          ? { ...item, state: "retired" as const }
          : item
      )
    })))
  }
)

/**
 * Save a tool flow from completed requests, or replace a saved one.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const saveFlow = Store.defineAction(
  "connections.saveFlow",
  (world: World, id: string, name: string, receipts: ReadonlyArray<string>, trigger: JsonObject, onFailure: string) => {
    const steps = receipts.flatMap((receipt) => {
      const execution = world.connections.executions.find((item) => item.id === receipt)
      const account = world.connections.accounts.find((item) => item.id === execution?.connection)

      return execution
        ? [{
          app: execution.app,
          operation: execution.operation,
          target: execution.target,
          account: account?.label ?? ""
        }]
        : []
    })
    if (steps.length !== receipts.length) return Result.fail(new Missing({}))
    const flow = {
      id,
      name,
      enabled: true,
      trigger: trigger as ConnectionsSlice["flows"][number]["trigger"],
      onFailure,
      nextAt: trigger.kind === "manual" ? null : world.now + 60 * minute,
      steps,
      runs: []
    }

    return Store.change(
      update(world, ({ flows }) => ({
        flows: flows.some((item) => item.id === id) ? replace(flows, id, () => flow) : [flow, ...flows]
      })),
      { resource: "integration", id, name: "flow.saved" }
    )
  }
)

/**
 * Run, pause, enable or delete a saved flow. A run completes at once with the flow's receipts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const controlFlow = Store.defineAction(
  "connections.controlFlow",
  (world: World, id: string, action: "run" | "pause" | "enable" | "delete"): Outcome<Missing | Conflict> => {
    const flow = world.connections.flows.find((item) => item.id === id)
    if (!flow) return Result.fail(new Missing({}))
    if (action === "run" && !flow.enabled) return Result.fail(new Conflict({}))
    const run = {
      id: localId("flowRun", next(world)),
      status: "completed",
      updated: world.now,
      receipts: flow.runs[0]?.receipts ?? [],
      reason: null
    }

    return Store.change(
      update(world, ({ flows, sequence }) => ({
        flows: action === "delete"
          ? flows.filter((item) => item.id !== id)
          : replace(flows, id, (item) =>
            action === "run"
              ? { ...item, runs: [run, ...item.runs] }
              : { ...item, enabled: action === "enable" }),
        sequence: sequence + 1
      })),
      { resource: "integration", id, name: "flow." + action }
    )
  }
)

// --- Syncs --------------------------------------------------------------------------------------------------------

/**
 * Schedule a sync for a binding's operation, or reschedule the existing one.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const scheduleSync = Store.defineAction(
  "connections.schedule",
  (
    world: World,
    binding: string,
    revision: number,
    operation: string,
    interval: number
  ): Outcome<Missing | Conflict> => {
    const grant = world.connections.bindings.find((item) => item.id === binding && item.active)
    if (!grant) return Result.fail(new Missing({}))
    if (grant.revision !== revision) return Result.fail(new Conflict({}))
    const current = world.connections.syncs.find((item) => item.binding === binding && item.operation === operation)
    const id = current?.id ?? localId("sync", next(world))
    const sync: ConnectionsSlice["syncs"][number] = {
      id,
      binding: BindingId.make(grant.id),
      revision,
      operation,
      interval,
      due: world.now + interval,
      generation: current?.generation ?? 0,
      pages: current?.pages ?? 0,
      state: "active",
      lastSuccess: current?.lastSuccess ?? null,
      reason: null,
      failures: 0
    }

    return Store.change(
      update(world, ({ syncs, sequence }) => ({
        syncs: current ? replace(syncs, id, () => sync) : [sync, ...syncs],
        sequence: sequence + 1
      })),
      { resource: "sync", id, name: "sync.scheduled" }
    )
  }
)

/**
 * Pause a sync, or refresh it now.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeSync = Store.defineAction(
  "connections.changeSync",
  (world: World, id: string, action: "pause" | "refresh") =>
    world.connections.syncs.some((item) => item.id === id)
      ? Store.change(
        update(world, ({ syncs }) => ({
          syncs: replace(syncs, id, (sync) =>
            action === "pause"
              ? { ...sync, state: "paused" }
              : { ...sync, state: "active", due: world.now, generation: sync.generation + 1, lastSuccess: world.now })
        })),
        { resource: "sync", id, name: "sync." + action }
      )
      : Result.fail(new Missing({}))
)

/**
 * Every tool action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const toolActions: ReadonlyArray<Store.AnyAction<World>> = [
  runTool,
  decideTool,
  resumeTool,
  loseTool,
  proposeTools,
  publishTools,
  saveFlow,
  controlFlow,
  scheduleSync,
  changeSync
]
