/**
 * Typed application generation and owner-only intelligence management.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Budgets from "@envoyos/protocol/ai/Budgets"
import * as Catalog from "@envoyos/protocol/ai/Catalog"
import * as Connections from "@envoyos/protocol/ai/Connections"
import * as Embeddings from "@envoyos/protocol/ai/Embeddings"
import * as ModelGeneration from "@envoyos/protocol/ai/Generation"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import * as AIBudgets from "@envoyos/protocol/AIBudgets"
import { FilterRequest, FilterResult } from "@envoyos/protocol/Filters"
import * as Knowledge from "@envoyos/protocol/Knowledge"
import * as Library from "@envoyos/protocol/Library"
import { DesignRequest, DesignResult } from "@envoyos/protocol/WidgetDesign"
import { Budget, FreshSignInRequired, Malformed, Reauthorize } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema, Struct } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { HomeOrigin, OwnerSession, Surface } from "./Security.ts"

const error = [...operationErrors, FreshSignInRequired, Reauthorize, Budget, Malformed]

const id = { id: Uuid }

const identified = Schema.Struct(id)

const instructions = Schema.Array(Library.Instruction)

const app = { app: Schema.NonEmptyString }

/**
 * An AI role an installed application declares in its manifest.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeclaredRole = Schema.Struct({
  app: Uuid,
  name: Schema.String,
  role: Schema.String,
  title: Schema.String,
  modes: Schema.Array(Schema.Literals(["text", "structured", "embedding", "vision"])),
  streaming: Schema.Boolean,
  tools: Schema.Boolean
})

const history = { history: Schema.optionalKey(Schema.Literal("true")) }

/**
 * Model profiles, limits, evaluations, library and search index controls.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const intelligence = HttpApiGroup.make("intelligence").add(
  HttpApiEndpoint.post("designWidget", "/system/ai/widget", { payload: DesignRequest, success: DesignResult, error })
    .annotate(HomeOrigin, true).annotate(OpenApi.Summary, "Design a home widget from a description"),
  HttpApiEndpoint.post("filters", "/system/ai/filters", { payload: FilterRequest, success: FilterResult, error })
    .annotate(OpenApi.Summary, "Suggest list filters for a question"),
  HttpApiEndpoint.get("localModels", "/system/ai/local-models", {
    success: Schema.Array(Profiles.Profile.fields.model),
    error
  }).annotate(OpenApi.Summary, "List models found on the local Ollama server"),
  HttpApiEndpoint.get("catalog", "/system/ai/catalog", { success: Schema.Array(Catalog.CatalogEntry), error }).annotate(
    OpenApi.Summary,
    "List the model catalog with prices"
  ),
  HttpApiEndpoint.get("providers", "/system/ai/providers", { success: Schema.Array(Profiles.Provider), error })
    .annotate(
      OpenApi.Summary,
      "List the supported model providers"
    ),
  HttpApiEndpoint.get("connections", "/system/ai/connections", { success: Schema.Array(Connections.Connection), error })
    .annotate(OpenApi.Summary, "List the owner's provider keys"),
  HttpApiEndpoint.post("addConnection", "/system/ai/connections/named", {
    payload: Connections.NewConnection,
    success: identified,
    error
  }).annotate(OpenApi.Summary, "Add a named provider key"),
  HttpApiEndpoint.post("updateConnection", "/system/ai/connections/:id", {
    params: id,
    payload: Connections.ChangeConnection,
    success: identified,
    error
  }).annotate(OpenApi.Summary, "Rotate, enable or disable a provider key"),
  HttpApiEndpoint.post("testConnection", "/system/ai/connections/:id/test", {
    params: id,
    payload: Schema.Struct({ provider: Profiles.Provider }),
    success: Schema.Array(Schema.String),
    error
  }).annotate(OpenApi.Summary, "Test a provider key against its provider"),
  HttpApiEndpoint.post("connect", "/system/ai/connections", {
    payload: Connections.Secret,
    success: identified,
    error
  }).annotate(OpenApi.Summary, "Store a provider key"),
  HttpApiEndpoint.post("install", "/system/ai/install", {
    payload: Connections.ModelSetup,
    success: Schema.Array(Profiles.Profile),
    error
  }).annotate(OpenApi.Summary, "Store a provider key and set up model profiles"),
  HttpApiEndpoint.get("profiles", "/system/ai/profiles", { success: Schema.Array(Profiles.Profile), error }).annotate(
    OpenApi.Summary,
    "List the configured model profiles"
  ),
  HttpApiEndpoint.get("models", "/system/ai/models", { success: Schema.Array(Profiles.ModelSummary), error }).annotate(
    OpenApi.Summary,
    "List the available models"
  ),
  HttpApiEndpoint.post("configure", "/system/ai/profiles", {
    payload: Profiles.Profile,
    success: Profiles.Profile,
    error
  })
    .annotate(OpenApi.Summary, "Save a model profile"),
  HttpApiEndpoint.get("budgets", "/system/ai/budgets", { success: Schema.Array(AIBudgets.BudgetStatus), error })
    .annotate(OpenApi.Summary, "List the owner's AI budgets"),
  HttpApiEndpoint.get("roles", "/system/ai/roles", {
    success: Schema.Array(DeclaredRole),
    error
  }).annotate(OpenApi.Summary, "List the AI roles that applications declare"),
  HttpApiEndpoint.post("assignRole", "/system/ai/roles", {
    payload: Profiles.Assignment,
    success: Profiles.Assignment,
    error
  })
    .annotate(OpenApi.Summary, "Assign a model profile to an AI role"),
  HttpApiEndpoint.post("removeBudget", "/system/ai/budgets/:id/remove", { params: id, success: identified, error })
    .annotate(OpenApi.Summary, "Remove an AI budget"),
  HttpApiEndpoint.post("budget", "/system/ai/budgets", {
    payload: Budgets.Budget,
    success: AIBudgets.BudgetStatus,
    error
  })
    .annotate(OpenApi.Summary, "Set an AI budget"),
  HttpApiEndpoint.post("settle", "/system/ai/settle", {
    payload: Budgets.Settlement,
    success: AIBudgets.RequestRecord,
    error
  }).annotate(OpenApi.Summary, "Settle the verified cost of an AI request"),
  HttpApiEndpoint.get("costs", "/system/ai/costs", {
    query: { from: Schema.optionalKey(Schema.NumberFromString), to: Schema.optionalKey(Schema.NumberFromString) },
    success: Schema.Array(AIBudgets.CostRow),
    error
  }).annotate(OpenApi.Summary, "Summarize AI costs over a time range"),
  HttpApiEndpoint.get("usageSummary", "/system/ai/usage-summary", {
    query: { from: Schema.optionalKey(Schema.NumberFromString), to: Schema.optionalKey(Schema.NumberFromString) },
    success: AIBudgets.UsageSummary,
    error
  }).annotate(OpenApi.Summary, "Summarize AI request outcomes over a time range"),
  HttpApiEndpoint.get("requests", "/system/ai/requests", { success: Schema.Array(AIBudgets.RequestRecord), error })
    .annotate(OpenApi.Summary, "List AI requests"),
  HttpApiEndpoint.get("request", "/system/ai/requests/:id", { params: id, success: AIBudgets.RequestRecord, error })
    .annotate(OpenApi.Summary, "Read one AI request"),
  HttpApiEndpoint.get("history", "/system/ai/evaluations", { success: Schema.Array(Knowledge.Evaluation), error })
    .annotate(OpenApi.Summary, "List past evaluations"),
  HttpApiEndpoint.post("evaluate", "/system/ai/evaluations", {
    payload: Knowledge.EvaluationRequest,
    success: Knowledge.Evaluation,
    error
  }).annotate(OpenApi.Summary, "Run an evaluation"),
  HttpApiEndpoint.post("index", "/system/ai/index/:app", {
    params: app,
    payload: Knowledge.Index,
    success: Knowledge.IndexResult,
    error
  }).annotate(OpenApi.Summary, "Index an application's documents for search"),
  HttpApiEndpoint.get("skills", "/system/skills", { query: history, success: instructions, error }).annotate(
    OpenApi.Summary,
    "List published skills"
  ),
  HttpApiEndpoint.get("prompts", "/system/prompts", { query: history, success: instructions, error }).annotate(
    OpenApi.Summary,
    "List published prompts"
  ),
  HttpApiEndpoint.post("publish", "/system/instructions", {
    payload: Library.Instruction,
    success: Library.Instruction,
    error
  }).annotate(OpenApi.Summary, "Publish a skill, prompt or instructions"),
  HttpApiEndpoint.get("memories", "/system/memories", { success: Schema.Array(Library.MemoryRecord), error }).annotate(
    OpenApi.Summary,
    "List saved memories"
  ),
  HttpApiEndpoint.post("remember", "/system/memories", {
    payload: Library.Memory,
    success: Library.MemorySaved,
    error
  }).annotate(OpenApi.Summary, "Save a memory"),
  HttpApiEndpoint.post("change", "/system/memories/:id", {
    params: id,
    payload: Library.Action,
    success: Library.MemoryChanged,
    error
  }).annotate(OpenApi.Summary, "Confirm, pin, unpin or delete a memory")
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
    HttpApiEndpoint.post("generate", "/ai/generate", {
      payload: ModelGeneration.GenerationRequest,
      success: ModelGeneration.Generation,
      error
    }).annotate(
      OpenApi.Summary,
      "Generate text from a request"
    ),
    HttpApiEndpoint.post("stream", "/ai/stream", {
      payload: ModelGeneration.GenerationRequest,
      success: HttpApiSchema.StreamSse({ data: ModelGeneration.Chunk, keepAlive: "5 seconds" }),
      error
    }).annotate(OpenApi.Summary, "Stream generated text as server-sent events"),
    HttpApiEndpoint.post("structured", "/ai/structured", {
      payload: ModelGeneration.GenerationRequest,
      success: ModelGeneration.Generation,
      error
    }).annotate(
      OpenApi.Summary,
      "Generate structured output from a request"
    ),
    HttpApiEndpoint.post("embed", "/ai/embed", {
      payload: Embeddings.EmbeddingRequest.mapFields(Struct.omit(["inputs"])).mapFields(
        Struct.assign({ prompt: Embeddings.EmbeddingInput })
      ),
      success: Embeddings.EmbeddingResult,
      error
    }).annotate(
      OpenApi.Summary,
      "Compute embeddings for the input"
    ),
    HttpApiEndpoint.post("retrieve", "/ai/retrieve", { payload: Knowledge.Query, success: Knowledge.Retrieval, error })
      .annotate(OpenApi.Summary, "Retrieve matching passages from the index"),
    HttpApiEndpoint.post("grounded", "/ai/grounded", {
      payload: Knowledge.GroundedRequest,
      success: Knowledge.Grounded,
      error
    }).annotate(OpenApi.Summary, "Answer a question from retrieved passages"),
    HttpApiEndpoint.post("prompt", "/ai/prompt", {
      payload: Schema.Struct({
        input: ModelGeneration.GenerationRequest,
        context: Library.Selection,
        parameters: Schema.optionalKey(
          Schema.JsonObject.annotate({
            description: "Open by design: checked against the JSON Schema of the prompt the owner published."
          })
        )
      }),
      success: ModelGeneration.Generation,
      error
    }).annotate(OpenApi.Summary, "Run a published prompt with parameters")
  )
    .prefix(`/${app}`)
    .middleware(OwnerSession)
    .annotate(Surface, app)
    .annotate(OpenApi.Description, `Send the __Host-${app} session cookie, and x-csrf on POST.`)
