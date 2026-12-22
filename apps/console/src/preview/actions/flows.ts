/**
 * The connections domain's saved tool flows: save, run, pause and delete them, and advance their runs the way the
 * server's tool runner does. Named `connections.<verb>` like the rest of the domain.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import type { ConnectionsSlice } from "../world/connections.ts"
import { localId } from "../world/localIds.ts"
import type { World } from "../world/World.ts"
import { type JsonObject, next, type Outcome, replace, update } from "./connectionsChange.ts"
import { resumeTool, runTool } from "./tools.ts"

const minute = 60_000

type Flow = ConnectionsSlice["flows"][number]
type FlowRun = Flow["runs"][number]

const setRun = (world: World, flow: string, run: string, change: Partial<FlowRun>) =>
  update(world, ({ flows }) => ({
    flows: replace(flows, flow, (item) => ({
      ...item,
      runs: replace(item.runs, run, (row) => ({ ...row, ...change }))
    }))
  }))

// One pass of the server's tool runner over a run: call the current step under a key that stays the same across
// passes, move on when it completes, and stop where it waits for approval or fails. A failed run pauses a flow set to
// pause on failure.
const advance = (world: World, flowId: string, runId: string): Store.Change<World> => {
  let current = world
  const events: Array<Store.Event> = []

  for (;;) {
    const flow = current.connections.flows.find((item) => item.id === flowId)
    const run = flow?.runs.find((item) => item.id === runId)

    if (!flow || !run || (run.status !== "ready" && run.status !== "pending")) return { world: current, events }

    // A waiting run holds the receipt of its current step last; a ready run has completed every receipt it holds.
    const index = run.status === "pending" ? run.receipts.length - 1 : run.receipts.length
    const step = flow.steps[index]

    if (!step) return { world: setRun(current, flowId, runId, { status: "completed", updated: current.now }), events }

    const key = "flow." + runId + "." + index
    const existing = current.connections.executions.find((item) => item.key === key)
    const binding = current.connections.bindings.find((item) =>
      item.active && item.app === step.app && item.operations.includes(step.operation)
    )
    const outcome = existing?.state === "approved"
      ? resumeTool.apply(current, existing.id)
      : existing
      ? Result.succeed({ world: current, events: [] })
      : binding
      ? runTool.apply(
        current,
        binding.id,
        binding.revision,
        step.operation,
        current.connections.flowInputs[flowId]?.[index] ?? {},
        key,
        "workflow"
      )
      : Result.fail(new Missing({}))

    if (Result.isFailure(outcome)) {
      const failed = setRun(current, flowId, runId, {
        status: "failed",
        reason: outcome.failure._tag,
        updated: current.now
      })
      const paused = flow.onFailure === "pause"
        ? update(failed, ({ flows }) => ({ flows: replace(flows, flowId, (item) => ({ ...item, enabled: false })) }))
        : failed
      return { world: paused, events }
    }

    current = outcome.success.world
    events.push(...outcome.success.events)
    const receipt = current.connections.executions.find((item) => item.key === key)
    // `runTool` and `resumeTool` store the receipt under `key`, so this only stops a run the simulator lost track of.
    if (!receipt) return { world: current, events }

    const status = receipt.state === "completed"
      ? index + 1 === flow.steps.length ? "completed" : "ready"
      : receipt.state === "pending" || receipt.state === "running"
      ? receipt.state
      : "failed"
    current = setRun(current, flowId, runId, {
      status,
      receipts: [...run.receipts.slice(0, index), receipt.id],
      reason: status === "failed" ? receipt.reason ?? receipt.state : null,
      updated: current.now
    })
    if (status !== "ready") return { world: current, events }
  }
}

/**
 * Save a tool flow from completed requests, or replace a saved one. Each step replays its request's input.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const saveFlow = Store.defineAction(
  "connections.saveFlow",
  (world: World, id: string, name: string, receipts: ReadonlyArray<string>, trigger: JsonObject, onFailure: string) => {
    const sources = receipts.flatMap((receipt) => {
      const execution = world.connections.executions.find((item) => item.id === receipt)
      return execution ? [execution] : []
    })
    if (sources.length !== receipts.length) return Result.fail(new Missing({}))

    const steps = sources.map((execution) => ({
      app: execution.app,
      operation: execution.operation,
      target: execution.target,
      account: world.connections.accounts.find((item) => item.id === execution.connection)?.label ?? ""
    }))
    const flow: Flow = {
      id,
      name,
      enabled: true,
      trigger: trigger as Flow["trigger"],
      onFailure,
      nextAt: trigger.kind === "manual" ? null : world.now + 60 * minute,
      steps,
      runs: []
    }

    return Store.change(
      update(world, ({ flows, flowInputs }) => ({
        flows: flows.some((item) => item.id === id) ? replace(flows, id, () => flow) : [flow, ...flows],
        flowInputs: { ...flowInputs, [id]: sources.map((execution) => execution.input) }
      })),
      { resource: "integration", id, name: "flow.saved" }
    )
  }
)

/**
 * Run, pause, enable or delete a saved flow. A run calls its steps in order until one waits for approval or fails.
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

    const event = { resource: "integration", id, name: "flow." + action }

    if (action === "run") {
      const run: FlowRun = {
        id: localId("flowRun", next(world)),
        status: "ready",
        updated: world.now,
        receipts: [],
        reason: null
      }
      const started = update(world, ({ flows, sequence }) => ({
        flows: replace(flows, id, (item) => ({ ...item, runs: [run, ...item.runs] })),
        sequence: sequence + 1
      }))
      const { world: advanced, events } = advance(started, id, run.id)

      return Store.change(advanced, event, ...events)
    }

    return Store.change(
      update(world, ({ flows }) => ({
        flows: action === "delete"
          ? flows.filter((item) => item.id !== id)
          : replace(flows, id, (item) => ({ ...item, enabled: action === "enable" }))
      })),
      event
    )
  }
)

/**
 * Advance every waiting flow run whose current request the owner approved, as the tool runner's next pass does.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const advanceFlows = Store.defineAction("connections.advanceFlows", (world: World) => {
  let current = world
  const events: Array<Store.Event> = []
  for (const flow of world.connections.flows) {
    if (!flow.enabled) continue

    for (const run of flow.runs) {
      if (run.status !== "pending") continue

      const result = advance(current, flow.id, run.id)
      current = result.world
      events.push(...result.events)
    }
  }

  return Store.change(current, ...events)
})

/**
 * Every flow action, for the domain's action list.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const flowActions: ReadonlyArray<Store.AnyAction<World>> = [saveFlow, controlFlow, advanceFlows]
