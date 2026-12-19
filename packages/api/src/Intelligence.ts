/**
 * Typed application generation and owner-only intelligence management.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as AI from "@envoyos/protocol/AI"
import * as AIBudgets from "@envoyos/protocol/AIBudgets"
import { filterRequest, filterResult } from "@envoyos/protocol/Filters"
import * as Knowledge from "@envoyos/protocol/Knowledge"
import * as Library from "@envoyos/protocol/Library"
import { designRequest, designResult } from "@envoyos/protocol/WidgetDesign"
import { Budget, FreshSignInRequired, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { OwnerSession, Surface } from "./Security.ts"

const error = [...operationErrors, FreshSignInRequired, Reauthorize, Budget, Malformed]

const id = { id: Uuid }

const identified = Schema.Struct(id)

const instructions = Schema.Array(Library.instruction)

const app = { app: Schema.NonEmptyString }

const history = { history: Schema.optionalKey(Schema.Literal("true")) }

/**
 * Model profiles, limits, evaluations, library and search index controls.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const intelligence = HttpApiGroup.make("intelligence").add(
  HttpApiEndpoint.post("designWidget", "/system/ai/widget", { payload: designRequest, success: designResult, error }),
  HttpApiEndpoint.post("filters", "/system/ai/filters", { payload: filterRequest, success: filterResult, error }),
  HttpApiEndpoint.get("localModels", "/system/ai/local-models", {
    success: Schema.Array(AI.profile.fields.model),
    error
  }),
  HttpApiEndpoint.get("catalog", "/system/ai/catalog", { success: Schema.Array(AI.catalogEntry), error }),
  HttpApiEndpoint.get("providers", "/system/ai/providers", { success: Schema.Array(AI.providers), error }),
  HttpApiEndpoint.get("connections", "/system/ai/connections", { success: Schema.Array(AI.connection), error }),
  HttpApiEndpoint.post("addConnection", "/system/ai/connections/named", {
    payload: AI.newConnection,
    success: identified,
    error
  }),
  HttpApiEndpoint.post("updateConnection", "/system/ai/connections/:id", {
    params: id,
    payload: AI.changeConnection,
    success: identified,
    error
  }),
  HttpApiEndpoint.post("testConnection", "/system/ai/connections/:id/test", {
    params: id,
    payload: Schema.Struct({ provider: AI.providers }),
    success: Schema.Array(Schema.String),
    error
  }),
  HttpApiEndpoint.post("connect", "/system/ai/connections", {
    payload: AI.secret,
    success: identified,
    error
  }),
  HttpApiEndpoint.post("install", "/system/ai/install", {
    payload: AI.installation,
    success: Schema.Array(AI.profile),
    error
  }),
  HttpApiEndpoint.get("profiles", "/system/ai/profiles", { success: Schema.Array(AI.profile), error }),
  HttpApiEndpoint.get("models", "/system/ai/models", { success: Schema.Array(AI.ModelSummary), error }),
  HttpApiEndpoint.post("configure", "/system/ai/profiles", { payload: AI.profile, success: AI.profile, error }),
  HttpApiEndpoint.get("budgets", "/system/ai/budgets", { success: Schema.Array(AIBudgets.BudgetStatus), error }),
  HttpApiEndpoint.get("roles", "/system/ai/roles", {
    success: Schema.Array(Schema.Struct({
      app: Uuid,
      name: Schema.String,
      role: Schema.String,
      title: Schema.String,
      modes: Schema.Array(Schema.Literals(["text", "structured", "embedding", "vision"])),
      streaming: Schema.Boolean,
      tools: Schema.Boolean
    })),
    error
  }),
  HttpApiEndpoint.post("assignRole", "/system/ai/roles", { payload: AI.assignment, success: AI.assignment, error }),
  HttpApiEndpoint.post("removeBudget", "/system/ai/budgets/:id/remove", { params: id, success: identified, error }),
  HttpApiEndpoint.post("budget", "/system/ai/budgets", { payload: AI.budget, success: AIBudgets.BudgetStatus, error }),
  HttpApiEndpoint.post("settle", "/system/ai/settle", {
    payload: AI.settlement,
    success: AIBudgets.RequestRecord,
    error
  }),
  HttpApiEndpoint.get("usage", "/system/ai/usage", { success: Schema.Array(AIBudgets.RequestRecord), error }),
  HttpApiEndpoint.get("costs", "/system/ai/costs", {
    query: { from: Schema.optionalKey(Schema.NumberFromString), to: Schema.optionalKey(Schema.NumberFromString) },
    success: Schema.Array(AIBudgets.CostRow),
    error
  }),
  HttpApiEndpoint.get("requests", "/system/ai/requests", { success: Schema.Array(AIBudgets.RequestRecord), error }),
  HttpApiEndpoint.get("request", "/system/ai/requests/:id", { params: id, success: AIBudgets.RequestRecord, error }),
  HttpApiEndpoint.get("history", "/system/ai/evaluations", { success: Schema.Array(Knowledge.Evaluation), error }),
  HttpApiEndpoint.post("evaluate", "/system/ai/evaluations", {
    payload: Knowledge.evaluation,
    success: Knowledge.Evaluation,
    error
  }),
  HttpApiEndpoint.post("index", "/system/ai/index/:app", {
    params: app,
    payload: Knowledge.index,
    success: Knowledge.IndexResult,
    error
  }),
  HttpApiEndpoint.get("skills", "/system/skills", { query: history, success: instructions, error }),
  HttpApiEndpoint.get("prompts", "/system/prompts", { query: history, success: instructions, error }),
  HttpApiEndpoint.post("publish", "/system/instructions", {
    payload: Library.instruction,
    success: Library.instruction,
    error
  }),
  HttpApiEndpoint.get("memories", "/system/memories", { success: Schema.Array(Library.MemoryRecord), error }),
  HttpApiEndpoint.post("remember", "/system/memories", {
    payload: Library.memory,
    success: Library.MemorySaved,
    error
  }),
  HttpApiEndpoint.post("change", "/system/memories/:id", {
    params: id,
    payload: Library.action,
    success: Library.MemoryChanged,
    error
  })
).middleware(OwnerSession).annotate(OpenApi.Description, "Send the __Host-system session cookie, and x-csrf on POST.")

/**
 * Generation for one registered application under `/<app>/ai`. The app comes from the route and the session
 * surface, never from the model payload. Only the owner's session for that app is admitted.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const applicationAI = <const App extends string>(app: App) =>
  HttpApiGroup.make(`ai:${app}`).add(
    HttpApiEndpoint.post("generate", "/ai/generate", { payload: AI.request, success: AI.result, error }),
    HttpApiEndpoint.post("stream", "/ai/stream", {
      payload: AI.request,
      success: HttpApiSchema.StreamSse({ data: AI.chunk, keepAlive: "5 seconds" }),
      error
    }),
    HttpApiEndpoint.post("structured", "/ai/structured", { payload: AI.request, success: AI.result, error }),
    HttpApiEndpoint.post("embed", "/ai/embed", { payload: AI.request, success: AI.result, error }),
    HttpApiEndpoint.post("retrieve", "/ai/retrieve", { payload: Knowledge.query, success: Knowledge.Retrieval, error }),
    HttpApiEndpoint.post("grounded", "/ai/grounded", {
      payload: Knowledge.grounded,
      success: Knowledge.Grounded,
      error
    }),
    HttpApiEndpoint.post("prompt", "/ai/prompt", {
      payload: Schema.Struct({
        input: AI.request,
        context: Library.selection,
        parameters: Schema.optionalKey(
          Schema.JsonObject.annotate({
            description: "Open by design: checked against the JSON Schema of the prompt the owner published."
          })
        )
      }),
      success: AI.result,
      error
    })
  )
    .prefix(`/${app}`)
    .middleware(OwnerSession)
    .annotate(Surface, app)
    .annotate(OpenApi.Description, `Send the __Host-${app} session cookie, and x-csrf on POST.`)
