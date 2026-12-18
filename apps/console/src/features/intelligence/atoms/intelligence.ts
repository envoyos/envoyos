/**
 * Intelligence projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Predicate } from "effect"
import { Atom } from "effect/reactivity"

import { type Projection, rows } from "../../../atoms/context.ts"

const connectionsAtom = EnvoyosApiClient.query("intelligence", "connections", {
  reactivityKeys: queryKeys.intelligence.list
})

const intelligenceModelsAtom = EnvoyosApiClient.query("intelligence", "profiles", {
  reactivityKeys: queryKeys.intelligence.list
})

const intelligenceBudgetsAtom = EnvoyosApiClient.query("intelligence", "budgets", {
  reactivityKeys: queryKeys.intelligence.list
})

const intelligenceUsageAtom = EnvoyosApiClient.query("intelligence", "usage", {
  reactivityKeys: queryKeys.intelligence.list
})

const intelligenceCostsAtom = EnvoyosApiClient.query("intelligence", "costs", {
  query: {},
  reactivityKeys: queryKeys.intelligence.list
})

const installedRolesAtom = EnvoyosApiClient.query("intelligence", "roles", {
  reactivityKeys: [...queryKeys.intelligence.list, ...queryKeys.platform.list]
})

const agentSetupAtom = EnvoyosApiClient.query("agents", "setup", {
  reactivityKeys: [...queryKeys.intelligence.list, ...queryKeys.platform.list]
})

const agentsListAtom = EnvoyosApiClient.query("agents", "list", {
  reactivityKeys: queryKeys.intelligence.list
})

const agentsHistoryAtom = EnvoyosApiClient.query("agents", "history", {
  reactivityKeys: queryKeys.intelligence.list
})

/** @internal */
export const consentAtom = Atom.family((request: string) =>
  Atom.make((get) =>
    request === "preview" ?
      Effect.succeed({
        fresh: true,
        clientId: "envoyos-desktop",
        name: "Weekly review",
        redirect: "http://127.0.0.1:8123/callback"
      }) :
      get.result(EnvoyosApiClient.query("mcp", "request", { params: { request } }))
  ).pipe(Atom.setIdleTTL(0))
)

const catalogueAtom = EnvoyosApiClient.query("mcp", "catalogue", { reactivityKeys: queryKeys.intelligence.list })

const mcpGrantsAtom = EnvoyosApiClient.query("mcp", "grants", { reactivityKeys: queryKeys.intelligence.list })
const mcpClientsAtom = EnvoyosApiClient.query("mcp", "clients", {
  reactivityKeys: queryKeys.intelligence.list
})

const mcpSessionsAtom = EnvoyosApiClient.query("mcp", "sessions", {
  reactivityKeys: queryKeys.intelligence.list
})

const mcpHistoryAtom = EnvoyosApiClient.query("mcp", "history", {
  reactivityKeys: queryKeys.intelligence.list
})

/**
 * Read intelligence endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const intelligenceQueries = {
  "providers": (_view, get) => get.result(connectionsAtom),
  "ai-access": (_view, get) => get.result(intelligenceModelsAtom).pipe(Effect.map(rows)),
  "models": (_view, get) => get.result(intelligenceModelsAtom).pipe(Effect.map(rows)),
  "budgets": (_view, get) =>
    get.result(intelligenceBudgetsAtom).pipe(
      Effect.map((value) =>
        rows(value).map((row) =>
          Predicate.isObject(row.config)
            ? {
              ...row,
              ...row.config,
              name: row.config.app || row.config.agent || row.config.provider || "All applications"
            }
            : row
        )
      )
    ),
  "usage": Effect.fnUntraced(function*(_view, get) {
    const recent = rows(yield* get.result(intelligenceUsageAtom))
    const totals = rows(yield* get.result(intelligenceCostsAtom))
    return [...recent, ...totals].map((item) => ({
      ...item,
      title: item.app ?? "system",
      ...(typeof item.finished === "number" && item.state !== "reconciled" &&
        { durationMs: item.finished - Number(item.started) }),
      ...(item.cost === null && { outstanding: item.reserved }),
      tokens: Number(item.input ?? 0) + Number(item.output ?? 0)
    }))
  }),
  "agents": (_view, get) => get.result(agentsListAtom),
  "agent-runs": (_view, get) => get.result(agentsHistoryAtom).pipe(Effect.map(rows)),
  "mcp": Effect.fnUntraced(function*(_view, get) {
    const clients = yield* get.result(mcpClientsAtom)
    const grants = yield* get.result(mcpGrantsAtom)
    const names = new Map(clients.map((client) => [client.id, client.name]))

    return [
      ...(yield* get.result(catalogueAtom)).map((item) => ({ ...item, id: item.name, section: item.kind + "s" })),
      ...clients.map((item) => ({
        ...item,
        lastUse: item.lastUsed,
        app: item.scopes.map((scope) => scope.app).join(", "),
        status: item.revoked ? "Revoked" : item.expires <= Date.now() ? "Expired" : "Active",
        access: [
          ...item.scopes.flatMap(
            (s) => [
              ...s.tools ?? [],
              ...s.content ?? [],
              ...s.prompts ? ["Summarize"] : [],
              ...s.resources ? ["Reports"] : []
            ]
          ),
          ...grants.filter((g) => g.client === item.id).map((g) => g.operation + " on " + g.target)
        ].join(", "),
        section: "Clients"
      })),
      ...(yield* get.result(mcpSessionsAtom)).map((item) => ({
        ...item,
        name: names.get(item.client) ?? "Unknown client",
        status: item.closed ? "Closed" : item.expires <= Date.now() ? "Expired" : "Connected",
        section: "Sessions"
      })),
      ...(yield* get.result(mcpHistoryAtom)).map((item) => ({
        ...item,
        clientName: names.get(item.client),
        section: "Invocations"
      }))
    ]
  })
} satisfies Record<string, Projection>

const agentsInspectAtom = Atom.family((id: string) =>
  EnvoyosApiClient.query("agents", "inspect", { params: { id }, reactivityKeys: queryKeys.intelligence.detail(id) })
)

/**
 * Related records loaded when the inspector opens.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const intelligenceDetails = {
  "agents": (_view, get) => get.result(agentSetupAtom),
  "ai-access": (_view, get) => get.result(installedRolesAtom),
  "agent-runs": ({ id }, get) => get.result(agentsInspectAtom(id)).pipe(Effect.map((run) => run.steps))
} satisfies Record<string, Projection>
