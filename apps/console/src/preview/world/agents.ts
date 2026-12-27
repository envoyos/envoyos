/**
 * The agents and MCP parts of the intelligence slice: registered agents, their runs with steps, the emergency stop,
 * and the MCP catalogue, clients, grants, sessions, invocations and pending consent requests.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentRunDetail, AgentSummary } from "@envoyos/api/Agents"
import type { CatalogueItem, ConsentRequest, McpGrant } from "@envoyos/api/Mcp"
import type { Definition } from "@envoyos/protocol/Agents"
import { type Activity, type Client, type Session, systemApp, systemTools } from "@envoyos/protocol/Mcp"
import { AgentId, AgentRunId, BindingId } from "@envoyos/sdk/Identifiers"

import type { Cast, CastAgent } from "../cast.ts"
import { previewId, previewTraceId } from "../ids.ts"
import { tideContent, tideTools } from "./tideTools.ts"

/**
 * A run as the world keeps it: the run page's detail, which the run list strips to its summary.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AgentRun = typeof AgentRunDetail.Type

/**
 * Agents, their runs and the stop switches. `stopped` lists the apps whose agents the owner paused.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AgentsSlice {
  readonly paused: boolean
  readonly stopped: ReadonlyArray<string>
  readonly list: ReadonlyArray<typeof AgentSummary.Type>
  readonly runs: ReadonlyArray<AgentRun>
}

/**
 * A client authorization request waiting on the owner's consent.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ConsentRecord = typeof ConsentRequest.Type & { readonly request: string }

/**
 * The MCP part of the slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface McpSlice {
  readonly catalogue: ReadonlyArray<typeof CatalogueItem.Type>
  readonly clients: ReadonlyArray<typeof Client.Type>
  readonly grants: ReadonlyArray<typeof McpGrant.Type>
  readonly sessions: ReadonlyArray<typeof Session.Type>
  readonly history: ReadonlyArray<typeof Activity.Type>
  readonly requests: ReadonlyArray<ConsentRecord>
}

const minute = 60_000
const day = 86_400_000

/**
 * The `index`th consent request id: 43 URL-safe characters, as the authorization server issues them.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const consentId = (index: number) => ("previewConsent" + index).padEnd(43, "0")

// The operation an agent or MCP client may call on an account, by the account's provider.
const operationOf = (provider: string) =>
  provider === "google"
    ? "google.gmail.messages.list"
    : provider === "github"
    ? "github.issues.list"
    : provider + ".read"

const grantsOf = (cast: Cast, app: string) =>
  cast.connections.bindings.filter((binding) => binding.app === app).map((binding) => ({
    _tag: "connection" as const,
    binding: BindingId.make(binding.id),
    revision: 1,
    operation: operationOf(cast.connections.accounts.find((account) => account.id === binding.account)?.provider ?? ""),
    target: binding.slot === "inbox" ? "me" : "default"
  }))

const definitionOf = (cast: Cast, agent: CastAgent, index: number): typeof Definition.Type => ({
  name: index === 0 ? "research" : index === 1 ? "curator" : "assistant-" + index,
  instructions: index === 0 ? "Summarize recent activity" : "Help with " + agent.app,
  profile: index === 0 ? "tide-draft" : "tide-small",
  privacy: "internal",
  skills: index === 0 ? ["summarize"] : [],
  grants: grantsOf(cast, agent.app),
  maxTurns: index === 0 ? 12 : 4,
  maxTools: index === 0 ? 8 : 2,
  maxCost: index === 0 ? 250000 : 100000,
  maxTokens: index === 0 ? 8000 : 2000,
  timeout: 120000,
  retention: day
})

const statuses: ReadonlyArray<AgentRun["status"]> = [
  "running",
  "completed",
  "failed",
  "waiting_approval",
  "completed",
  "cancelled"
]

/**
 * A run of `agent`: its steps so far, and its answer once it completed.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeRun = (
  agent: typeof AgentSummary.Type,
  id: string,
  status: AgentRun["status"],
  created: number,
  now: number
): AgentRun => {
  const finished = status === "completed" || status === "failed" || status === "cancelled" ||
    status === "timed_out"
  const operation = agent.definition?.grants[0]?.operation ?? null
  const steps = [
    { kind: "start", operation: null, offset: 0 },
    { kind: "tool_call", operation, offset: 20_000 },
    { kind: "generation", operation: "Summarize results", offset: 40_000 },
    ...status === "waiting_approval" ? [{ kind: "approval", operation, offset: 50_000 }] : [],
    ...finished ? [{ kind: status === "completed" ? "answer" : status, operation: null, offset: 60_000 }] : []
  ].filter((step) => created + step.offset <= now)
  const budget = agent.definition?.maxCost ?? 100000

  return {
    id: AgentRunId.make(id),
    app: agent.app,
    agent: agent.id,
    revision: agent.revision,
    parent: null,
    status,
    turn: steps.length,
    calls: steps.filter((step) => step.kind === "tool_call").length,
    cost: status === "queued" ? 0 : Math.round(budget * (status === "failed" ? 1 : 0.13 * steps.length)),
    budget,
    reason: status === "failed" ? "Budget" : status === "cancelled" ? "Cancelled by the owner" : null,
    receipt: null,
    call: null,
    created,
    updated: created + (steps.at(-1)?.offset ?? 0),
    deadline: created + 120000,
    expires: created + day,
    steps: steps.map((step, generation) => ({
      run: AgentRunId.make(id),
      generation,
      kind: step.kind,
      operation: step.operation,
      reference: null,
      created: created + step.offset
    })),
    answer: status === "completed" ? "Three threads need a reply; drafts are ready for review." : null
  }
}

const runCounts = { fresh: 0, setup: 0, household: 6, heavy: 300 } as const

/**
 * Build the agents part from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const agentsSlice = (cast: Cast, now: number): AgentsSlice => {
  const list = cast.intelligence.agents.map((agent, index): typeof AgentSummary.Type => ({
    id: AgentId.make(agent.id),
    app: agent.app,
    name: agent.name,
    revision: index === 0 ? 3 : 1,
    paused: false,
    globalPaused: false,
    definition: definitionOf(cast, agent, index)
  }))
  const runs = list.length
    ? Array.from({ length: runCounts[cast.scenario] }, (_, index) => {
      // The household's runs alternate between the researcher and the curator; heavy spreads over every agent.
      const agent = cast.scenario === "household" ? list[index < 4 ? 0 : 1] : list[index % list.length]
      const status = index < statuses.length ? statuses[index] : index % 17 === 0 ? "failed" : "completed"

      return makeRun(agent, previewId("agentRun", index + 1), status, now - (5 + index * 37) * minute, now)
    })
    : []

  return { paused: false, stopped: [], list, runs }
}

const systemItems = systemTools.map((tool) => ({
  ...tool,
  app: systemApp,
  revision: 0,
  kind: "Tool" as const,
  access: "read" as const
}))

const catalogueOf = (cast: Cast): ReadonlyArray<typeof CatalogueItem.Type> => [
  ...systemItems,
  ...cast.platform.apps.some((app) => app.slug === "tide")
    ? [...tideTools, ...tideContent].map(({ app, name, revision, kind, access, description }) => ({
      app,
      name,
      revision,
      kind: kind as typeof CatalogueItem.Type["kind"],
      access: access as typeof CatalogueItem.Type["access"],
      description
    }))
    : []
]

const clientCounts = { fresh: 0, setup: 0, household: 2, heavy: 20 } as const

/**
 * A client the owner approved, which may use `app` and make changes there on its own.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeClient = (id: string, name: string, app: string, now: number): typeof Client.Type => ({
  id,
  name,
  clientId: name.toLowerCase().replaceAll(" ", "-"),
  lastUsed: null,
  scopes: [{ app, native: "write", tools: tideTools.map((tool) => tool.name), resources: true, prompts: true }],
  system: ["system.apps", "system.runs"],
  changes: "allow",
  writes: true,
  discovery: "dynamic",
  audience: "https://mcp.example.invalid/mcp",
  created: now,
  expires: now + 30 * day,
  revoked: false
})

/**
 * Build the MCP part from the cast and the tab's `now`. MCP needs an app that exposes tools: Tide.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const mcpSlice = (cast: Cast, now: number): McpSlice => {
  const catalogue = catalogueOf(cast)
  const count = catalogue.length > systemItems.length ? clientCounts[cast.scenario] : 0
  const clients = Array.from({ length: count }, (_, index) => ({
    ...makeClient(
      previewId("mcpClient", index + 1),
      index === 0 ? "Local editor" : index === 1 ? "Claude Desktop" : "Client " + (index + 1),
      "tide",
      now - (index + 1) * day
    ),
    lastUsed: now - (index + 1) * minute,
    // The household's second client was revoked; heavy revokes every fifth.
    revoked: index === 1 && cast.scenario === "household" || index % 5 === 4
  }))
  const active = clients.filter((item) => !item.revoked)
  const sessions = active.map((item, index) => ({
    id: previewId("mcpSession", index + 1),
    client: item.id,
    started: now - (10 + index) * minute,
    expires: now + 50 * minute,
    closed: false
  }))
  const binding = cast.connections.bindings.find((item) => item.app === "tide")
  const grants = binding
    ? active.map((item) => ({
      binding: BindingId.make(binding.id),
      revision: 1,
      operation: "google.gmail.messages.list",
      target: "me",
      app: "tide",
      client: item.id
    }))
    : []
  const history = active.length
    ? Array.from({ length: cast.scenario === "heavy" ? 300 : 12 }, (_, index) => ({
      id: previewId("mcpSession", 1000 + index),
      client: active[index % active.length].id,
      started: now - (index * 9 + 1) * minute,
      binding: index % 4 === 0 && binding ? BindingId.make(binding.id) : null,
      operation: index % 4 === 0 ? "google.gmail.messages.list" : tideTools[index % tideTools.length].name,
      trace: previewTraceId(6000 + index),
      state: index % 11 === 3 ? "failed" : "completed"
    }))
    : []
  const requests = count && cast.scenario !== "setup"
    ? [{
      request: consentId(1),
      fresh: true,
      clientId: "envoyos-desktop",
      name: "EnvoyOS Desktop",
      redirect: "http://127.0.0.1:33418/callback"
    }]
    : []

  return { catalogue, clients, grants, sessions, history, requests }
}
