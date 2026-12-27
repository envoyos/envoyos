/**
 * The agent and MCP actions of the intelligence domain: define and revoke agents, the emergency stop, run a task step
 * by step, cancel it, and approve, deny and revoke MCP clients. Agent changes announce an `agent` live hint for the
 * run or agent they touch, so the run list and the run page refresh as production's do. MCP has no live resource, so
 * its changes send a refresh.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { Configure } from "@envoyos/protocol/Agents"
import type { Changes, McpRegistration } from "@envoyos/protocol/Mcp"
import { Budget, Conflict, Missing } from "@envoyos/sdk/Errors"
import { AgentId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { type AgentRun, type AgentsSlice, makeClient, makeRun, type McpSlice } from "../world/agents.ts"
import { operations } from "../world/operations.ts"
import { budgetStatus } from "../world/spend.ts"
import type { World } from "../world/World.ts"

const agents = (world: World, patch: Partial<AgentsSlice>): World => ({
  ...world,
  intelligence: { ...world.intelligence, agents: { ...world.intelligence.agents, ...patch } }
})

const mcp = (world: World, patch: Partial<McpSlice>): World => ({
  ...world,
  intelligence: { ...world.intelligence, mcp: { ...world.intelligence.mcp, ...patch } }
})

type Outcome<E> = Result.Result<Store.Change<World>, E>

const hint = (id: string, name: string) => ({ resource: "agent", id, name })

const active = (status: AgentRun["status"]) =>
  status === "queued" || status === "running" || status === "waiting_children" || status === "waiting_approval"

/**
 * Create an agent, or save a new revision of one. A save over a revision someone already replaced conflicts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const configureAgent = Store.defineAction(
  "intelligence.configureAgent",
  (world: World, id: string, request: typeof Configure.Type): Outcome<Missing | Conflict> => {
    const list = world.intelligence.agents.list
    const { previous } = request
    const current = previous && list.find((item) => item.id === previous.id)

    if (previous && !current) return Result.fail(new Missing({}))
    if (previous && current && current.revision !== previous.revision) return Result.fail(new Conflict({}))

    const saved = {
      id: AgentId.make(current ? current.id : id),
      app: request.app,
      // The server names each revision from its definition, so an edit can rename the agent.
      name: request.definition.name,
      revision: (current?.revision ?? 0) + 1,
      paused: false,
      globalPaused: world.intelligence.agents.paused,
      definition: request.definition
    }

    return Store.change(
      agents(world, {
        list: current ? list.map((item) => item.id === saved.id ? saved : item) : [...list, saved]
      }),
      hint(saved.id, "agent.configured")
    )
  }
)

/**
 * Revoke an agent at the revision the owner read: it keeps its history and its revision but loses its definition. As
 * production, an agent already revoked, at another revision or unknown fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revokeAgent = Store.defineAction(
  "intelligence.revokeAgent",
  (world: World, id: string, revision: number): Outcome<Conflict> => {
    const agent = world.intelligence.agents.list.find((item) => item.id === id)
    if (!agent?.definition || agent.revision !== revision) return Result.fail(new Conflict({}))

    const { definition: _, ...revoked } = agent

    return Store.change(
      agents(world, { list: world.intelligence.agents.list.map((item) => item.id === id ? revoked : item) }),
      hint(id, "agent.revoked")
    )
  }
)

/**
 * Pause or resume every agent, or one app's agents.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const stopAgents = Store.defineAction(
  "intelligence.stopAgents",
  (world: World, paused: boolean, app: string | null) => {
    const { stopped } = world.intelligence.agents
    const next = app === null
      ? { paused, stopped }
      : {
        paused: world.intelligence.agents.paused,
        stopped: paused ? [...new Set([...stopped, app])] : stopped.filter((item) => item !== app)
      }

    return Store.change(
      agents(world, {
        ...next,
        list: world.intelligence.agents.list.map((item) => ({
          ...item,
          globalPaused: next.paused,
          paused: next.stopped.includes(item.app)
        }))
      }),
      ...world.intelligence.agents.list.map((item) => hint(item.id, "agent.paused"))
    )
  }
)

/**
 * Start a run of `agent` under `id`. A paused agent conflicts; a budget that blocks the agent or its app refuses
 * with `Budget`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const startAgentRun = Store.defineAction(
  "intelligence.startAgentRun",
  (world: World, id: string, agentId: string): Outcome<Missing | Conflict | Budget> => {
    const agent = world.intelligence.agents.list.find((item) => item.id === agentId)
    if (!agent?.definition) return Result.fail(new Missing({}))
    if (agent.paused || agent.globalPaused) return Result.fail(new Conflict({}))
    if (world.intelligence.agents.runs.some((item) => item.id === id)) {
      return Result.fail(new Conflict({ reason: "Duplicate" }))
    }

    const blocking = world.intelligence.budgets.map((policy) => budgetStatus(world.intelligence, policy, world.now))
      .find(({ config, usage }) =>
        usage.blocked && (config.app === undefined || config.app === agent.app) &&
        (config.agent === undefined || config.agent === agent.id)
      )
    if (blocking) {
      return Result.fail(
        new Budget({
          constraint: {
            id: blocking.id,
            kind: blocking.config.paused ? "paused" : "spend",
            period: blocking.config.period,
            resetsAt: blocking.usage.resetsAt
          }
        })
      )
    }

    return Store.change(
      agents(world, { runs: [makeRun(agent, id, "running", world.now, world.now), ...world.intelligence.agents.runs] }),
      hint(id, "agent.run.started")
    )
  }
)

/**
 * Stream the next step of a running run: a tool call or a generation, one turn at a time.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const advanceAgentRun = Store.defineAction(
  "intelligence.advanceAgentRun",
  (world: World, id: string): Outcome<Missing | Conflict> => {
    const run = world.intelligence.agents.runs.find((item) => item.id === id)
    if (!run) return Result.fail(new Missing({}))
    if (!active(run.status)) return Result.fail(new Conflict({}))

    const generation = run.steps.length
    const tool = generation % 2 === 1
    const operation = tool
      ? world.intelligence.agents.list.find((item) => item.id === run.agent)?.definition?.grants[0]?.operation ?? null
      : "Summarize results"
    const step = {
      run: run.id,
      generation,
      kind: tool ? "tool_call" : "generation",
      operation,
      reference: null,
      created: world.now
    }
    const advanced: AgentRun = {
      ...run,
      status: "running",
      turn: run.turn + 1,
      calls: run.calls + (tool ? 1 : 0),
      cost: Math.min(run.budget, run.cost + Math.round(run.budget / 12)),
      updated: world.now,
      steps: [...run.steps, step]
    }

    return Store.change(
      agents(world, { runs: world.intelligence.agents.runs.map((item) => item.id === id ? advanced : item) }),
      hint(id, "agent.run.step")
    )
  }
)

/**
 * End an active run as completed, failed or timed out.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const finishAgentRun = Store.defineAction(
  "intelligence.finishAgentRun",
  (
    world: World,
    id: string,
    status: "completed" | "failed" | "timed_out" | "waiting_approval"
  ): Outcome<Missing | Conflict> => {
    const run = world.intelligence.agents.runs.find((item) => item.id === id)
    if (!run) return Result.fail(new Missing({}))
    if (!active(run.status)) return Result.fail(new Conflict({}))

    const finished: AgentRun = {
      ...run,
      status,
      updated: world.now,
      reason: status === "failed" ? "Provider refused the request" : status === "timed_out" ? "Deadline passed" : null,
      answer: status === "completed" ? "Done: the summary is ready for review." : null,
      steps: [...run.steps, {
        run: run.id,
        generation: run.steps.length,
        kind: status === "completed" ? "answer" : status,
        operation: null,
        reference: null,
        created: world.now
      }]
    }

    return Store.change(
      agents(world, { runs: world.intelligence.agents.runs.map((item) => item.id === id ? finished : item) }),
      hint(id, "agent.run." + status)
    )
  }
)

/**
 * Cancel an active run. A run that already ended conflicts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const cancelAgentRun = Store.defineAction(
  "intelligence.cancelAgentRun",
  (world: World, id: string): Outcome<Missing | Conflict> => {
    const run = world.intelligence.agents.runs.find((item) => item.id === id)
    if (!run) return Result.fail(new Missing({}))
    if (!active(run.status)) return Result.fail(new Conflict({}))

    return Store.change(
      agents(world, {
        runs: world.intelligence.agents.runs.map((item) =>
          item.id === id ? { ...item, status: "cancelled", reason: "Cancelled by the owner", updated: world.now } : item
        )
      }),
      hint(id, "agent.run.cancelled")
    )
  }
)

/**
 * A client asks to connect: a consent request the owner answers on `/mcp?authorize=<request>`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const requestMcpConsent = Store.defineAction(
  "intelligence.requestMcpConsent",
  (world: World, request: string, name: string) =>
    world.intelligence.mcp.requests.some((item) => item.request === request)
      ? Result.fail(new Conflict({ reason: "Duplicate" }))
      : Store.change(mcp(world, {
        requests: [...world.intelligence.mcp.requests, {
          request,
          fresh: true,
          clientId: name.toLowerCase().replaceAll(" ", "-"),
          name,
          redirect: "http://127.0.0.1:33418/callback"
        }]
      }))
)

/**
 * Add an MCP client: approve its pending request, or, with no request, add it as the panel does. The client gets the
 * registration's scopes and grants.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const addMcpClient = Store.defineAction(
  "intelligence.addMcpClient",
  (world: World, id: string, name: string, registration: typeof McpRegistration.Type | null) => {
    const pending = registration &&
      world.intelligence.mcp.requests.find((item) => item.request === registration.request)
    if (registration && !pending) return Result.fail(new Missing({}))

    const base = makeClient(id, pending?.name ?? name, registration?.scopes[0]?.app ?? "tide", world.now)
    const added = registration && pending
      ? {
        ...base,
        clientId: pending.clientId,
        scopes: registration.scopes,
        system: registration.system,
        changes: registration.changes,
        writes: registration.scopes.some((scope) => scope.native === "write") ||
          registration.grants.some((grant) =>
            [...world.connections.imported, ...operations].find((item) => item.name === grant.operation)?.risk !==
            "read"
          ),
        discovery: registration.discovery
      }
      : base

    return Store.change(mcp(world, {
      clients: [added, ...world.intelligence.mcp.clients],
      grants: [
        ...world.intelligence.mcp.grants,
        ...(registration?.grants ?? []).map((grant) => ({ ...grant, client: id }))
      ],
      requests: world.intelligence.mcp.requests.filter((item) => item !== pending)
    }))
  }
)

/**
 * Deny a pending client request.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const denyMcpConsent = Store.defineAction(
  "intelligence.denyMcpConsent",
  (world: World, request: string) =>
    world.intelligence.mcp.requests.some((item) => item.request === request)
      ? Store.change(
        mcp(world, { requests: world.intelligence.mcp.requests.filter((item) => item.request !== request) })
      )
      : Result.fail(new Missing({}))
)

/**
 * Let an MCP client make changes on its own, or make it ask first. A revoked or expired client fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setMcpChanges = Store.defineAction(
  "intelligence.setMcpChanges",
  (world: World, id: string, changes: typeof Changes.Type): Outcome<Missing | Conflict> => {
    const client = world.intelligence.mcp.clients.find((item) => item.id === id)
    if (!client) return Result.fail(new Missing({}))
    if (client.revoked || client.expires <= world.now) return Result.fail(new Conflict({}))

    return Store.change(mcp(world, {
      clients: world.intelligence.mcp.clients.map((item) => item.id === id ? { ...item, changes } : item)
    }))
  }
)

/**
 * Remove an MCP client: revoke it and close its sessions. As production, removing it again succeeds, and its grants
 * stay, so they show what it held.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const removeMcpClient = Store.defineAction(
  "intelligence.removeMcpClient",
  (world: World, id: string): Outcome<Missing> => {
    if (!world.intelligence.mcp.clients.some((item) => item.id === id)) return Result.fail(new Missing({}))

    return Store.change(mcp(world, {
      clients: world.intelligence.mcp.clients.map((item) => item.id === id ? { ...item, revoked: true } : item),
      sessions: world.intelligence.mcp.sessions.map((item) => item.client === id ? { ...item, closed: true } : item)
    }))
  }
)

/**
 * Close one MCP session.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const closeMcpSession = Store.defineAction(
  "intelligence.closeMcpSession",
  (world: World, id: string): Outcome<Missing | Conflict> => {
    const target = world.intelligence.mcp.sessions.find((item) => item.id === id)
    if (!target) return Result.fail(new Missing({}))
    if (target.closed) return Result.fail(new Conflict({}))

    return Store.change(mcp(world, {
      sessions: world.intelligence.mcp.sessions.map((item) => item.id === id ? { ...item, closed: true } : item)
    }))
  }
)

/**
 * The agent and MCP actions.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const agentActions: ReadonlyArray<Store.AnyAction<World>> = [
  configureAgent,
  revokeAgent,
  stopAgents,
  startAgentRun,
  advanceAgentRun,
  finishAgentRun,
  cancelAgentRun,
  requestMcpConsent,
  addMcpClient,
  denyMcpConsent,
  setMcpChanges,
  removeMcpClient,
  closeMcpSession
]
