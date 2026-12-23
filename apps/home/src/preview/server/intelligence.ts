/**
 * The intelligence group, of which Home calls only the widget builder's `designWidget`. It answers from the question
 * alone, as Console's preview does. The other endpoints are Console's and answer `unsimulated`.
 * @stability unstable
 * @since 0.0.1
 */
import { unsimulated } from "@envoyos/preview/Transport"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { HomeApi } from "../api.ts"

/**
 * The intelligence handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const intelligenceRoutes = HttpApiBuilder.group(HomeApi, "intelligence", (handlers) =>
  handlers.handleAll({
    designWidget: ({ payload }) =>
      Effect.succeed({
        title: payload.question.slice(0, 64).trim(),
        blocks: [
          { kind: "text" as const, label: payload.question.slice(0, 96), value: 0 },
          { kind: "progress" as const, label: "Progress", value: 60 },
          { kind: "runs" as const, label: "Recent runs", value: 0 }
        ]
      }),
    filters: () => unsimulated("intelligence", "filters"),
    localModels: () => unsimulated("intelligence", "localModels"),
    catalog: () => unsimulated("intelligence", "catalog"),
    providers: () => unsimulated("intelligence", "providers"),
    connections: () => unsimulated("intelligence", "connections"),
    addConnection: () => unsimulated("intelligence", "addConnection"),
    updateConnection: () => unsimulated("intelligence", "updateConnection"),
    testConnection: () => unsimulated("intelligence", "testConnection"),
    connect: () => unsimulated("intelligence", "connect"),
    install: () => unsimulated("intelligence", "install"),
    profiles: () => unsimulated("intelligence", "profiles"),
    models: () => unsimulated("intelligence", "models"),
    configure: () => unsimulated("intelligence", "configure"),
    budgets: () => unsimulated("intelligence", "budgets"),
    roles: () => unsimulated("intelligence", "roles"),
    assignRole: () => unsimulated("intelligence", "assignRole"),
    removeBudget: () => unsimulated("intelligence", "removeBudget"),
    budget: () => unsimulated("intelligence", "budget"),
    settle: () => unsimulated("intelligence", "settle"),
    costs: () => unsimulated("intelligence", "costs"),
    usageSummary: () => unsimulated("intelligence", "usageSummary"),
    requests: () => unsimulated("intelligence", "requests"),
    request: () => unsimulated("intelligence", "request"),
    history: () => unsimulated("intelligence", "history"),
    evaluate: () => unsimulated("intelligence", "evaluate"),
    index: () => unsimulated("intelligence", "index"),
    skills: () => unsimulated("intelligence", "skills"),
    prompts: () => unsimulated("intelligence", "prompts"),
    publish: () => unsimulated("intelligence", "publish"),
    memories: () => unsimulated("intelligence", "memories"),
    remember: () => unsimulated("intelligence", "remember"),
    change: () => unsimulated("intelligence", "change")
  }))
