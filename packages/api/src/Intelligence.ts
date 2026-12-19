/**
 * Typed application generation and owner-only intelligence management.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as AI from "@envoyos/protocol/AI"
import { filterRequest, filterResult } from "@envoyos/protocol/Filters"
import * as Knowledge from "@envoyos/protocol/Knowledge"
import * as Library from "@envoyos/protocol/Library"
import { designRequest, designResult } from "@envoyos/protocol/WidgetDesign"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"

import { limited, uuid, workflowErrors } from "./Contract.ts"

const error = [
  ...workflowErrors,
  limited,
  Schema.TaggedStruct("Malformed", {}).annotate({ httpApiStatus: 502 }),
  Schema.TaggedStruct("Budget", { constraint: Schema.optionalKey(AI.constraint) }).annotate({ httpApiStatus: 402 })
]

const result = { success: Schema.Json, error }

const id = { id: uuid }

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
    success: Schema.Struct(id),
    error
  }),
  HttpApiEndpoint.post("updateConnection", "/system/ai/connections/:id", {
    params: id,
    payload: AI.changeConnection,
    success: Schema.Struct(id),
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
    success: Schema.Struct({ id: uuid }),
    error
  }),
  HttpApiEndpoint.post("install", "/system/ai/install", {
    payload: AI.installation,
    success: Schema.Array(AI.profile),
    error
  }),
  HttpApiEndpoint.get("profiles", "/system/ai/profiles", { success: Schema.Array(AI.profile), error }),
  HttpApiEndpoint.get("models", "/system/ai/models", result),
  HttpApiEndpoint.post("configure", "/system/ai/profiles", { payload: AI.profile, success: AI.profile, error }),
  HttpApiEndpoint.get("budgets", "/system/ai/budgets", result),
  HttpApiEndpoint.get("roles", "/system/ai/roles", {
    success: Schema.Array(Schema.Struct({
      app: uuid,
      name: Schema.String,
      role: Schema.String,
      title: Schema.String,
      modes: Schema.Array(Schema.Literals(["text", "structured", "embedding", "vision"])),
      streaming: Schema.Boolean,
      tools: Schema.Boolean
    })),
    error
  }),
  HttpApiEndpoint.post("assignRole", "/system/ai/roles", { payload: AI.assignment, ...result }),
  HttpApiEndpoint.post("removeBudget", "/system/ai/budgets/:id/remove", { params: id, ...result }),
  HttpApiEndpoint.post("budget", "/system/ai/budgets", { payload: AI.budget, ...result }),
  HttpApiEndpoint.post("settle", "/system/ai/settle", { payload: AI.settlement, ...result }),
  HttpApiEndpoint.get("usage", "/system/ai/usage", result),
  HttpApiEndpoint.get("costs", "/system/ai/costs", {
    query: { from: Schema.optionalKey(Schema.NumberFromString), to: Schema.optionalKey(Schema.NumberFromString) },
    ...result
  }),
  HttpApiEndpoint.get("requests", "/system/ai/requests", result),
  HttpApiEndpoint.get("request", "/system/ai/requests/:id", { params: id, ...result }),
  HttpApiEndpoint.get("history", "/system/ai/evaluations", result),
  HttpApiEndpoint.post("evaluate", "/system/ai/evaluations", { payload: Knowledge.evaluation, ...result }),
  HttpApiEndpoint.post("index", "/system/ai/index/:app", { params: app, payload: Knowledge.index, ...result }),
  HttpApiEndpoint.get("skills", "/system/skills", { query: history, ...result }),
  HttpApiEndpoint.get("prompts", "/system/prompts", { query: history, ...result }),
  HttpApiEndpoint.post("publish", "/system/instructions", {
    payload: Library.instruction,
    success: Library.instruction,
    error
  }),
  HttpApiEndpoint.get("memories", "/system/memories", result),
  HttpApiEndpoint.post("remember", "/system/memories", { payload: Library.memory, ...result }),
  HttpApiEndpoint.post("change", "/system/memories/:id", { params: id, payload: Library.action, ...result })
)

/**
 * Bind the app from the session route and never from the model payload.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const applicationAI = <const Name extends string>(name: Name) =>
  HttpApiGroup.make(name).add(
    HttpApiEndpoint.post("generate", "/ai/generate", { payload: AI.request, success: AI.result, error }),
    HttpApiEndpoint.post("stream", "/ai/stream", {
      payload: AI.request,
      success: HttpApiSchema.StreamSse({ data: AI.chunk, keepAlive: "5 seconds" }),
      error
    }),
    HttpApiEndpoint.post("structured", "/ai/structured", { payload: AI.request, success: AI.result, error }),
    HttpApiEndpoint.post("embed", "/ai/embed", { payload: AI.request, success: AI.result, error }),
    HttpApiEndpoint.post("retrieve", "/ai/retrieve", { payload: Knowledge.query, ...result }),
    HttpApiEndpoint.post("grounded", "/ai/grounded", { payload: Knowledge.grounded, ...result }),
    HttpApiEndpoint.post("prompt", "/ai/prompt", {
      payload: Schema.Struct({
        input: AI.request,
        context: Library.selection,
        parameters: Schema.optionalKey(Schema.JsonObject)
      }),
      success: AI.result,
      error
    })
  )
