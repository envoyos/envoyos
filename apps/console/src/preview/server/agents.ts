/**
 * The `agents` group: agents, their definitions, the emergency stop and their runs. Reads answer from the world
 * through `agentsFixtures`, so the encode test checks what is served; writes run the same actions the panel dispatches.
 * @stability unstable
 * @since 0.0.1
 */
import type { agents } from "@envoyos/api/Agents"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Missing } from "@envoyos/sdk/Errors"
import { AgentId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { cancelAgentRun, configureAgent, revokeAgent, stopAgents } from "../actions/agents.ts"
import { nextId } from "../actions/intelligence.ts"
import { shownLink } from "../world/links.ts"
import type { World } from "../world/World.ts"
import { cursorPage } from "./cursorPage.ts"
import { written } from "./written.ts"

// The server pages agent runs 100 at a time, newest first, without their steps and answers.
const historyPage = (world: World, before?: string) =>
  cursorPage(
    world.intelligence.agents.runs.map(({ steps: _, answer: __, ...run }) => run),
    before,
    100,
    (run) => run.id
  )

const world = Store.read<World>()

/**
 * What each simulated read of `agents` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const agentsFixtures = {
  agents: {
    // Domain C: observability, intelligence and connections
    // Every installed app may run agents; those with an account binding may also call tools, and each granted
    // operation link offers that operation as a tool.
    setup: (world) =>
      world.cast.platform.apps.filter((app) => app.status === "active").map((app) => {
        const slots = world.cast.connections.bindings.filter((binding) => binding.app === app.slug)
        const operations = world.platform.links.flatMap((row) => {
          const link = shownLink(row, world.platform)
          if (link.caller.slug !== app.slug || link.kind !== "operation" || link.status !== "granted") return []
          if (!link.title || !link.risk) return []

          return [{
            _tag: "operation" as const,
            app: link.provider.slug,
            operation: link.name,
            version: link.version,
            title: link.title,
            description: link.purpose,
            risk: link.risk
          }]
        })

        return {
          id: app.id,
          name: app.name,
          installed: true,
          tools: slots.length > 0,
          setup: slots.map((binding) => binding.slot),
          operations,
          templates: app.slug === "tide"
            ? [
              {
                name: "research",
                description: "Summarize what changed across the owner's accounts.",
                instructions: "Summarize recent activity"
              },
              // Calls a tool through Tide's Google binding, so the editor asks for the operation.
              {
                name: "inbox-digest",
                description: "Summarize unread mail",
                instructions: "Group unread messages by sender and flag deadlines.",
                operations: ["google.gmail.messages.list"]
              }
            ]
            : []
        }
      }),
    // The server lists active definitions only; a revoked agent keeps its runs but leaves the list.
    list: (world) => world.intelligence.agents.list.filter((agent) => agent.definition !== undefined),
    history: (world) => historyPage(world)
  }
} satisfies Testing.Fixtures<typeof agents, World>

const read = agentsFixtures.agents

/**
 * The `agents` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const agentsGroup = HttpApiBuilder.group(EnvoyosApi, "agents", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    setup: () => Effect.map(world, read.setup),
    list: () => Effect.map(world, read.list),
    configure: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      const id = payload.previous?.id ?? nextId("agent", current.intelligence.agents.list.map((item) => item.id))
      const next = yield* Store.act(configureAgent, id, payload)
      const { app, name, revision } = yield* written(next.intelligence.agents.list.find((item) => item.id === id))

      return { id: AgentId.make(id), app, name, revision }
    }),
    revoke: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(revokeAgent, params.id, payload.revision)
      const agent = yield* written(next.intelligence.agents.list.find((item) => item.id === params.id))

      return { id: params.id, revision: agent.revision, active: agent.definition !== undefined }
    }),
    stop: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(stopAgents, payload.paused, payload.app ?? null)

      return payload
    }),
    history: ({ query }) => Effect.map(world, (current) => historyPage(current, query.before)),
    inspect: Effect.fnUntraced(function*({ params }) {
      const run = (yield* world).intelligence.agents.runs.find((item) => item.id === params.id)
      if (!run) return yield* new Missing({})

      return run
    }),
    cancel: Effect.fnUntraced(function*({ params }) {
      yield* Store.act(cancelAgentRun, params.id)

      return { cancelled: 1 }
    })
  }))
