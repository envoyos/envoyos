/**
 * The `mcp` group: the MCP catalogue, clients, grants, sessions, invocations and consent requests. Reads answer from
 * the world through `mcpFixtures`, so the encode test checks what is served; writes run the same actions the panel
 * dispatches.
 * @stability unstable
 * @since 0.0.1
 */
import type { mcp } from "@envoyos/api/Mcp"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { addMcpClient, closeMcpSession, denyMcpConsent, removeMcpClient, setMcpChanges } from "../actions/agents.ts"
import { nextId } from "../actions/intelligence.ts"
import type { World } from "../world/World.ts"
import { cursorPage } from "./cursorPage.ts"

// The server pages sessions and invocations 100 at a time, newest first.
const byId = <A extends { readonly id: string }>(rows: ReadonlyArray<A>, before?: string) =>
  cursorPage(rows, before, 100, (row) => row.id)

const world = Store.read<World>()

/**
 * What each simulated read of `mcp` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const mcpFixtures = {
  mcp: {
    // Domain C: observability, intelligence and connections
    catalogue: (world) => world.intelligence.mcp.catalogue,
    clients: (world) => world.intelligence.mcp.clients,
    grants: (world) => world.intelligence.mcp.grants,
    sessions: (world) => byId(world.intelligence.mcp.sessions),
    history: (world) => byId(world.intelligence.mcp.history)
  }
} satisfies Testing.Fixtures<typeof mcp, World>

const read = mcpFixtures.mcp

const pending = Effect.fnUntraced(function*(request: string) {
  const found = (yield* world).intelligence.mcp.requests.find((item) => item.request === request)
  if (!found) return yield* new Missing({})

  return found
})

// The client's callback is a real local server outside the preview, so Console returns to its client list instead.
const backToClients = (current: World) => "/mcp?preview=" + encodeURIComponent(current.cast.scenario)

/**
 * The `mcp` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const mcpGroup = HttpApiBuilder.group(EnvoyosApi, "mcp", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    catalogue: () => Effect.map(world, read.catalogue),
    clients: () => Effect.map(world, read.clients),
    request: Effect.fnUntraced(function*({ params }) {
      const { request: _, ...consent } = yield* pending(params.request)

      return consent
    }),
    approve: Effect.fnUntraced(function*({ payload }) {
      yield* pending(payload.request)
      const current = yield* world
      const id = nextId("mcpClient", current.intelligence.mcp.clients.map((item) => item.id))
      yield* Store.act(addMcpClient, id, "", payload)

      return { redirect: backToClients(current) }
    }),
    deny: Effect.fnUntraced(function*({ payload }) {
      yield* pending(payload.request)
      yield* Store.act(denyMcpConsent, payload.request)

      return { redirect: backToClients(yield* world) }
    }),
    changes: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(setMcpChanges, params.id, payload.changes)

      return { id: params.id }
    }),
    revoke: Effect.fnUntraced(function*({ params }) {
      yield* Store.act(removeMcpClient, params.id)

      return { id: params.id }
    }),
    grants: () => Effect.map(world, read.grants),
    sessions: ({ query }) => Effect.map(world, (current) => byId(current.intelligence.mcp.sessions, query.before)),
    close: Effect.fnUntraced(function*({ params }) {
      yield* Store.act(closeMcpSession, params.id)

      return { id: params.id }
    }),
    history: ({ query }) => Effect.map(world, (current) => byId(current.intelligence.mcp.history, query.before))
  }))
