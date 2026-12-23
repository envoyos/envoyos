/**
 * Installed services run only after the authorization transaction has committed.
 * @stability unstable
 * @since 0.0.1
 */
import * as Operations from "@envoyos/agents/Operations"
import * as Runs from "@envoyos/agents/Runs"
import * as Tools from "@envoyos/agents/Tools"
import type { AIConfig } from "@envoyos/ai/AIConfig"
import * as Budgets from "@envoyos/ai/Budgets"
import * as Connections from "@envoyos/ai/Connections"
import { AIError } from "@envoyos/ai/Errors"
import * as Gateway from "@envoyos/ai/Gateway"
import * as Models from "@envoyos/ai/Models"
import { usage } from "@envoyos/ai/Reports"
import { Prompt, ServiceError } from "@envoyos/api/Installed"
import type { Installation } from "@envoyos/applications/Registry"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import type { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { deployment, IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import { search } from "@envoyos/integrations/Catalogue"
import type { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { linkStatus } from "@envoyos/notifications/TelegramCommands"
import { AgentSubmission } from "@envoyos/protocol/Agents"
import { fromPrompt, GenerationRequest } from "@envoyos/protocol/ai/Generation"
import { AgentId, AgentRunId } from "@envoyos/sdk/Identifiers"
import type { Chunk, Failure } from "@envoyos/sdk/Intelligence"
import { and, eq } from "drizzle-orm"
import { Effect, Schema, Stream } from "effect"
import { type HttpClient, HttpServerResponse } from "effect/http"

import { IntelligenceSettings } from "../../config/IntelligenceSettings.ts"
import { call } from "../applications/Calls.ts"
import { publishInstalled } from "../events/Publish.ts"
import { connections } from "../integrations/Installed.ts"
import { notify, preferencesOf } from "../notifications/Installed.ts"
import { jobs } from "../workflows/Jobs.ts"

/**
 * Whether an installed app may use intelligence for a role now: denied, disabled, unassigned, exhausted or available.
 * @internal
 */
export const aiAvailability = Effect.fnUntraced(
  function*(client: Installation, resource: string | undefined) {
    const { now } = yield* RequestContext

    const actor = yield* CurrentActor
    const tx = yield* CurrentTransaction
    const roles = client.release.manifest.intelligence?.filter(({ role }) =>
      resource === undefined || role === resource
    )
    if (actor?.kind !== "owner" || !client.grants.includes("intelligence.use") || !roles?.length) {
      return { _tag: "Denied" } as const
    }
    if ((yield* IntelligenceSettings).paused) return { _tag: "Disabled" } as const

    const items = yield* Models.currentProfiles(tx, actor.id)
    const environment = yield* deployment
    let disabled = false
    let exhausted = false
    for (const { role } of roles) {
      const assigned = Models.assigned(items, client.id, role)
      if (!assigned) {
        if (items.some((item) => item.roles.some((grant) => grant.app === client.id && grant.role === role))) {
          disabled = true
        }
        continue
      }
      if (assigned.connection) {
        const [key] = yield* tx.select({ suspended: vault.suspended }).from(vault).where(and(
          eq(vault.id, assigned.connection),
          eq(vault.owner, actor.id),
          eq(vault.service, "ai"),
          eq(vault.purpose, environment + ":" + assigned.provider)
        ))
        if (!key) continue
        if (key.suspended) {
          disabled = true
          continue
        }
      }
      const state = yield* Budgets.availability(tx, actor.id, environment, now, {
        app: client.id,
        role,
        provider: assigned.provider,
        model: assigned.model
      })
      if (state === "Available") return { _tag: state } as const
      if (state === "QuotaExceeded") exhausted = true
      else disabled = true
    }
    if (exhausted) return { _tag: "QuotaExceeded" } as const
    return disabled ? { _tag: "Disabled" } as const : { _tag: "NotConfigured" } as const
  },
  Effect.tapCause((cause) => Effect.logWarning("AI availability check failed", cause)),
  Effect.catch(() => Effect.succeed({ _tag: "Unavailable" } as const))
)

const modelInput = Schema.Union([
  Schema.Struct({ action: Schema.Literal("availability") }),
  Schema.Struct({
    action: Schema.Literal("usage"),
    days: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 90 }))
  }),
  Schema.Struct({ action: Schema.Literal("structured"), prompt: Prompt, schema: Schema.JsonObject }),
  Schema.Struct({ action: Schema.Literals(["generate", "stream", "embed", "estimate"]), prompt: Prompt })
])

const agentInput = Schema.Union([
  Schema.Struct({ action: Schema.Literals(["list", "inspect", "cancel"]) }),
  Schema.Struct({ action: Schema.Literal("submit"), input: AgentSubmission })
])

const agents = Effect.fnUntraced(function*(principal: Principal, app: string, resource: string, payload: Schema.Json) {
  const command = yield* Schema.decodeUnknownEffect(agentInput, { onExcessProperty: "error" })(payload)
  if (command.action === "list" && resource === "definitions") {
    const definitions = yield* Runs.list(principal)
    const catalogue = search()
    const listed = yield* Effect.forEach(
      definitions,
      ({ id, name, revision, definition, paused, globalPaused }) =>
        Effect.gen(function*() {
          if (!definition) return []
          const { profile, maxCost, maxTurns, maxTools, timeout, privacy, grants } = definition
          const provided = yield* Operations.list(app, Tools.operations(grants))
          return [{
            id,
            name,
            revision,
            profile,
            maxCost,
            maxTurns,
            maxTools,
            timeout,
            privacy,
            paused: paused || globalPaused,
            memory: definition.memory ?? false,
            children: definition.children?.length ?? 0,
            tools: [
              ...Tools.bindings(grants).map(({ operation, target }) => {
                const risk = catalogue.find((item) => item.name === operation)?.risk ?? "unknown"
                return { operation, target, risk, approval: risk !== "read" }
              }),
              ...provided.map(({ name, grant, risk }) => ({
                operation: name,
                target: grant.app,
                risk,
                approval: risk !== "read"
              }))
            ]
          }]
        })
    )
    return listed.flat()
  }

  if (command.action === "submit") {
    if (!Schema.is(AgentId)(resource)) return yield* new ServiceError({ reason: "Invalid" })
    return yield* Runs.submit(principal, app, resource, command.input)
  }
  if (!Schema.is(AgentRunId)(resource)) return yield* new ServiceError({ reason: "Invalid" })
  if (command.action === "cancel") {
    yield* Runs.cancel(principal, resource, app)
    return { id: resource, status: "cancelled" }
  }
  if (command.action !== "inspect") return yield* new ServiceError({ reason: "Invalid" })

  const { id, status, cost, answer, steps } = yield* Runs.inspect(principal, resource, app)
  return {
    id,
    status,
    cost,
    answer,
    steps: steps.map(({ kind, created, operation }) => ({ kind, created, operation }))
  }
})

/**
 * Runs an authorized installed-app service operation and wraps its value in a data reply.
 * @internal
 */
export const serve = Effect.fn("Installed.service")(function*(
  principal: Principal,
  client: Installation,
  issuer: string,
  operation: string,
  resource: string,
  payload: Schema.Json
) {
  const app = client.id
  yield* Effect.annotateCurrentSpan({ app: client.slug, installationId: client.id })
  const reply = (value: Schema.Json) => ({
    _tag: "Data",
    application: client.slug,
    installation: app,
    issuer,
    origin: client.origin,
    allowed: true,
    value
  })
  const headers = { "cache-control": "no-store" }
  const json = (value: Schema.Json) => HttpServerResponse.jsonUnsafe(reply(value), { headers })
  const streaming = operation === "intelligence.use" &&
    Schema.is(Schema.Struct({ action: Schema.Literal("stream") }))(payload)
  const frames = (source: Stream.Stream<Schema.Json>) =>
    HttpServerResponse.stream(
      source.pipe(Stream.map((value) => JSON.stringify(reply(value)) + "\n"), Stream.encodeText),
      { headers: { ...headers, "content-type": "application/x-ndjson" } }
    )

  return yield* Effect.gen(function*() {
    if (operation === "events.publish") return json(yield* publishInstalled(principal, client, resource, payload))
    if (operation === "telegram.commands") {
      if (resource !== "link" || payload !== null) return yield* new ServiceError({ reason: "Invalid" })
      const db = yield* Database

      return json(yield* db.transaction((tx) => linkStatus(tx, principal.owner)))
    }
    if (operation === "notifications.send") return json(yield* notify(principal.owner, client, resource, payload))
    if (operation === "notifications.preferences") {
      return json(yield* preferencesOf(principal.owner, client, resource, payload))
    }
    if (operation === "jobs.run") return json(yield* jobs(app, principal.owner, resource, payload))
    if (operation === "apps.call") return json(yield* call(client, principal.owner, resource, payload))
    if (operation === "agents.run") return json(yield* agents(principal, app, resource, payload))
    if (operation !== "intelligence.use") return json(yield* connections(principal, app, operation, resource, payload))

    const role = client.release.manifest.intelligence?.find((item) => item.role === resource)
    if (!role) return yield* new ServiceError({ reason: "Denied" })

    const input = yield* Schema.decodeUnknownEffect(modelInput, { onExcessProperty: "error" })(payload)
    const assigned = Models.assigned(yield* Models.list(principal), app, resource)
    if (input.action === "availability" || input.action === "usage") {
      const ready = !(yield* IntelligenceSettings).paused && assigned &&
        (!assigned.connection ||
          (yield* Connections.list(principal)).some((item) => item.id === assigned.connection && item.enabled))

      if (input.action === "availability") return json(Boolean(ready))
      const report = yield* usage(principal, app, resource, input.days)
      return json({
        ...report,
        model: ready ? assigned.model : null,
        ...(ready ? { assignment: { profile: assigned.name, revision: assigned.revision } } : {})
      })
    }
    if (!assigned) return yield* new ServiceError({ reason: "NotConfigured" })

    const { role: name, tools, image } = input.prompt
    const pin = input.prompt.assignment
    if (pin && (pin.profile !== assigned.name || pin.revision !== assigned.revision)) {
      return yield* new ServiceError({ reason: "Conflict" })
    }

    const mode = input.action === "structured" ? "structured" : input.action === "embed" ? "embedding" : "text"
    if (
      name !== resource || !role.modes.includes(mode) ||
      (image && (mode !== "structured" || !role.modes.includes("vision"))) || (streaming && !role.streaming) ||
      (tools?.length && !role.tools)
    ) {
      return yield* new ServiceError({ reason: "Denied" })
    }

    const query = yield* Schema.decodeUnknownEffect(GenerationRequest)(
      fromPrompt(input.prompt, mode, input.action === "structured" ? input.schema : undefined)
    )
    const source = { requireRole: true, ...(pin ? { pinnedProfile: pin.profile } : {}) }
    if (input.action === "estimate") return json(yield* Gateway.estimate(principal, app, query, source))
    if (input.action === "embed") {
      const { key, profile, revision, privacy, maxCost, prompt } = query
      const batch = {
        key,
        profile,
        inputs: [prompt],
        ...(revision !== undefined && { revision }),
        ...(privacy && { privacy }),
        ...(maxCost !== undefined && { maxCost })
      }

      return json(yield* Gateway.embed(principal, app, batch, source))
    }
    if (streaming) {
      const context = yield* Effect.context<
        Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
      >()
      return frames(Gateway.stream(principal, app, query, source).pipe(Stream.provideContext(context)))
    }
    return json(yield* Gateway.generate(principal, app, query, source))
  }).pipe(Effect.catch((error) => {
    const domain = error instanceof IntegrationError || error instanceof AIError || error instanceof ServiceError
    const failure = domain ? error.reason : error._tag === "SchemaError" ? "Invalid" : "Unavailable"
    const charge = error instanceof AIError ? Gateway.chargeStatus(error) : undefined
    const details = {
      ...(error instanceof AIError && error.receipt && { receipt: error.receipt }),
      ...(error instanceof AIError && error.constraint && { constraint: error.constraint }),
      ...(error instanceof AIError && error.detail && { detail: error.detail })
    }

    // The app sees only "Unavailable", so the cause reaches the operator through the log.
    const report = !domain && failure === "Unavailable"
      ? Effect.logError("installed-service-failure", error).pipe(Effect.annotateLogs({ operation }))
      : Effect.void

    if (streaming) {
      const chunk: typeof Chunk.Type = { type: "failed", reason: failure, charge: charge ?? "uncharged", ...details }
      return Effect.as(report, frames(Stream.succeed(chunk)))
    }

    const value: typeof Failure.Type = { failure, ...(charge && { charge }), ...details }
    return Effect.as(report, json(value))
  }))
})
