/**
 * Rehearse the request and approval lifecycle without contacting a provider.
 * @stability unstable
 * @since 0.0.1
 */
import { invocation } from "@envoyos/protocol/Integrations"
import { importApi, type Route } from "@envoyos/protocol/OpenApi"
import { apiSignIn, discovery, oauthEndpoint } from "@envoyos/protocol/OpenApiOAuth"
import { routeInput, selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import { BindingId } from "@envoyos/sdk/Identifiers"
import { Effect, Result, Schema, SchemaRepresentation } from "effect"
import { Atom } from "effect/reactivity"
import type { DisplayRecord } from "../../lib/displayRecord.ts"
import snapshot from "./operations.snap?raw"

const catalog = Schema.fromJsonString(Schema.Struct({
  host: Schema.String,
  name: Schema.String,
  description: Schema.String,
  target: Schema.String,
  risk: Schema.String,
  provider: Schema.String,
  approval: Schema.Boolean,
  scopes: Schema.Array(Schema.String),
  paged: Schema.Boolean,
  input: Schema.Struct({
    dialect: Schema.Literal("draft-2020-12"),
    schema: Schema.JsonObject,
    definitions: Schema.Record(Schema.String, Schema.JsonObject)
  }),
  output: Schema.JsonObject
}))
const definitions = snapshot.trim().split("\n").map((line) => Schema.decodeUnknownSync(catalog)(line))

/** @internal */
export const operations = definitions.map(({ input: _input, output: _output, host: _host, ...item }) => item)

/** @internal */
export const builtIn = (name: string) => definitions.find((item) => item.name === name)

/**
 * The record lists the tool rehearsal reads and changes in place.
 * @internal
 */
export type ToolFixtures = Record<"accounts" | "bindings" | "executions" | "integrations", Array<DisplayRecord>>

type Step = { app: string; target: string; account: string; request: typeof invocation.Type }

/** @internal */
export function toolRuns(fixtures: ToolFixtures) {
  const clients = new Set<string>()
  const revocable = new Set<string>()
  const targets = new Map<string, ReadonlyArray<Route>>()
  const routes = new Map<string, Route>()
  const inputs = new Map<string, Step>()
  const findAccount = (id: unknown) => fixtures.accounts.find((item) => item.id === id)
  const binding = (id: unknown) => fixtures.bindings.find((item) => item.id === id && item.active)
  for (const row of fixtures.executions) {
    const grant = binding(row.binding)
    if (!grant || !row.source) continue
    inputs.set(String(row.id), {
      app: String(row.app),
      target: String(row.target),
      account: String(findAccount(grant.connection)?.label),
      request: {
        key: String(row.id),
        binding: BindingId.make(String(grant.id)),
        revision: Number(grant.revision),
        operation: String(row.operation),
        input: row.operation === "github.issues.create"
          ? { title: "Fix upload progress", body: "Show pending uploads while offline." }
          : { search: "is:unread" }
      }
    })
  }

  function addRoute(route: Route) {
    routes.set(route.id, route)
    fixtures.integrations.unshift({
      name: route.id,
      description: route.description,
      provider: "openapi",
      target: "server",
      risk: route.method === "GET" ? "read" : route.method === "DELETE" ? "delete" : "write",
      approval: route.method !== "GET",
      scopes: route.oauth?.required ?? (route.auth ? [route.auth] : []),
      paged: false
    })
  }

  function check(row: DisplayRecord) {
    const request = Schema.decodeUnknownSync(invocation)(row)
    const grant = binding(request.binding)
    const account = findAccount(grant?.connection)
    const tool = fixtures.integrations.find((item) => item.name === request.operation)
    const route = routes.get(request.operation)
    if (
      !grant || grant.revision !== request.revision || grant.app !== row.app || account?.state !== "active" ||
      !Array.isArray(grant.operations) || !grant.operations.includes(request.operation) || !tool ||
      tool.provider !== account.provider ||
      route && !routeInput(route, request.input)
    ) throw new Error("Invalid request")
    const item = builtIn(request.operation)
    if (
      item && !Schema.is(SchemaRepresentation.fromJsonSchemaDocument(item.input, { patterns: "apply" }))(request.input)
    ) {
      throw new Error("Invalid input")
    }
    const policy = Schema.is(Schema.JsonObject)(grant.policy) ? grant.policy : {}
    if (typeof policy.expiresAt === "number" && policy.expiresAt <= Date.now()) throw new Error("Access expired")
    const fields = policy.inputFields
    if (Array.isArray(fields) && Object.keys(request.input).some((key) => !fields.includes(key))) {
      throw new Error("Field unavailable")
    }
    if (Array.isArray(policy.destinations) && !policy.destinations.includes(request.input.to)) {
      throw new Error("Recipient unavailable")
    }
    const day = Math.floor(Date.now() / 86400000)
    const used =
      fixtures.executions.filter((r) =>
        r.binding === grant.id && r.state === "completed" && Math.floor(Number(r.started) / 86400000) === day
      ).length
    const dailyRemaining = typeof policy.dailyCalls === "number" ? Math.max(0, policy.dailyCalls - used) : null
    if (dailyRemaining === 0) throw new Error("Daily limit reached")
    return { grant, account, tool, request, dailyRemaining }
  }

  function run(row: DisplayRecord, source: string) {
    const { grant, account, tool, request } = check(row)
    const receipt = {
      id: crypto.randomUUID(),
      digest: crypto.randomUUID(),
      source,
      app: grant.app,
      binding: grant.id,
      revision: grant.revision,
      connection: grant.connection,
      target: grant.target,
      operation: request.operation,
      provider: account.provider,
      started: Date.now(),
      state: tool.approval ? "pending" : "completed"
    }
    inputs.set(receipt.id, {
      app: String(grant.app),
      target: String(grant.target),
      account: String(account.label),
      request
    })
    fixtures.executions.unshift(receipt)
    return receipt
  }

  function complete(id: string) {
    const receipt = fixtures.executions.find((row) => row.id === id)
    const step = inputs.get(id)
    if (!step || receipt?.state !== "approved") throw new Error("Approval required")
    check({ ...step.request, app: step.app })
    Object.assign(receipt, { state: "completed" })
  }

  return {
    complete,
    input: Atom.family((id: string) =>
      Atom.make(
        Effect.try(() => {
          const step = inputs.get(id)
          if (!step) throw new Error("Unknown request")
          check({ ...step.request, app: step.app })
          return step
        }).pipe(Effect.mapError(() => new Missing()))
      )
    ),
    schema: Atom.family((name: string) =>
      Atom.make(
        Effect.try(() => {
          const route = routes.get(name)
          if (route) {
            const input: Schema.JsonObject = {
              schema: {
                type: "object",
                properties: route.properties,
                required: route.required,
                additionalProperties: false
              }
            }
            const output: Schema.JsonObject = { schema: {} }
            return { name, input, output }
          }
          const item = builtIn(name)
          if (!item) throw new Error("Unknown tool")
          return { name, input: item.input, output: item.output }
        }).pipe(Effect.mapError(() => new Missing()))
      )
    ),
    step(id: string) {
      const step = inputs.get(id)
      if (
        !step ||
        !fixtures.executions.some((item) => item.id === id && item.source === "owner" && item.state === "completed")
      ) throw new Error("Missing step")
      check({ ...step.request, app: step.app })
      return step
    },
    run,
    change(action: string, row: DisplayRecord): Effect.Effect<unknown, unknown> | undefined {
      if (action === "discoverApi") {
        return Effect.try(() => {
          const input = Schema.decodeUnknownSync(discovery)(row)
          const manual = !!(input.authorization || input.token)
          const issuer = input.issuer || URL.parse(input.authorization)?.origin || input.origin
          const authorization = manual ? input.authorization : issuer + "/authorize"
          const token = manual ? input.token : issuer + "/token"
          if (
            oauthEndpoint(issuer)?.search ||
            [issuer, authorization, token, ...input.revocation ? [input.revocation] : []].some((url) =>
              !oauthEndpoint(url)
            )
          ) throw new Error("Invalid endpoints")
          return {
            origin: input.origin,
            issuer,
            authorization,
            token,
            revocation: manual ? input.revocation : issuer + "/revoke",
            saved: clients.has(JSON.stringify(input)),
            callback: "https://api.example.com/integrations/openapi/preview/callback",
            metadata: !manual,
            issuerParameter: false,
            registration: manual ? "" : issuer + "/register",
            scopes: manual ? [] : ["offline_access"],
            methods: ["none"],
            resource: manual ? "" : input.origin
          }
        })
      }
      if (action === "importOpenApi" || action === "authorizeApi") {
        return Effect.try(() => {
          const consent = action === "authorizeApi" ? Schema.decodeUnknownSync(apiSignIn)(row) : undefined
          if (consent && "reconnect" in consent) {
            const account = findAccount(consent.reconnect)
            const stored = targets.get(consent.reconnect)
            if (!account?.oauth || !stored) throw new Error("Unknown account")
            if (
              account.state === "disconnected" &&
              [...routes.keys()].some((name) => name.split(".")[1] === stored[0].id.split(".")[1])
            ) {
              throw new Error("Namespace in use")
            }
            Object.assign(account, { state: "active", expires: Date.now() + 3600000, revocation: null })
            for (const grant of fixtures.bindings) {
              if (grant.connection === account.id) Object.assign(grant, { active: false, status: "Revoked" })
            }
            for (const route of stored) if (!routes.has(route.id)) addRoute(route)
            return { id: account.id }
          }
          const input = consent?.source ?? Schema.decodeUnknownSync(importApi)(row)
          const selected = Result.getOrThrow(selectRoutes(input, !!consent))
          if (
            consent && selected.routes.some((r) => r.oauth?.required.some((scope) => !consent.scopes.includes(scope)))
          ) throw new Error("Missing scope")
          if ([...routes.keys()].some((name) => name.startsWith("openapi." + input.namespace + "."))) {
            throw new Error("Duplicate namespace")
          }
          const id = crypto.randomUUID()
          if (consent) {
            const key = JSON.stringify(consent.discovery)
            if (
              consent.discovery.origin !== selected.origin ||
              consent.mode === "saved" && !clients.has(key) ||
              consent.mode === "manual" && (!consent.clientId || consent.method !== "none" && !consent.clientSecret)
            ) throw new Error("Invalid OAuth client")
            if (!consent.discovery.authorization || consent.discovery.revocation) revocable.add(id)
            clients.add(key)
            targets.set(id, selected.routes)
          }
          fixtures.accounts.unshift({
            id,
            provider: "openapi",
            label: input.label,
            origin: selected.origin,
            health: "unchecked",
            state: "active",
            oauth: !!consent,
            expires: consent ? Date.now() + 3600000 : null,
            scopes: consent?.scopes ?? [],
            allowedOperations: selected.routes.map((r) => r.id)
          })
          for (const route of selected.routes) {
            addRoute(route)
          }
          return { id }
        })
      }
      if (action === "disconnect" && findAccount(row.id)?.provider === "openapi") {
        return Effect.sync(() => {
          const account = findAccount(row.id)
          const names = account?.allowedOperations
          if (Array.isArray(names)) {
            for (const name of names) routes.delete(String(name))
            fixtures.integrations = fixtures.integrations.filter((tool) => !names.includes(tool.name))
          }
          Object.assign(account ?? {}, {
            state: "disconnected",
            revocation: account?.oauth ? revocable.has(String(row.id)) ? "confirmed" : "unverified" : "manual"
          })
          for (const grant of fixtures.bindings) {
            if (grant.connection === row.id) Object.assign(grant, { active: false, status: "Revoked" })
          }
        })
      }
      if (action === "previewOperation") {
        // The API refuses a call outside the grant or with missing fields as Invalid, so preview does too.
        return Effect.try({
          try: () => {
            const { grant, tool, request, dailyRemaining } = check(row)
            return {
              provider: tool.provider,
              target: grant.target,
              operation: request.operation,
              inputFields: Object.keys(request.input),
              approval: tool.approval,
              dailyRemaining
            }
          },
          catch: () => new Invalid({})
        })
      }
      if (action === "runTool") {
        return Effect.try(() => {
          const receipt = run(row, "owner")
          return { receipt, data: receipt.state === "completed" ? { preview: true } : null, next: null }
        })
      }
      if (["decideOperation", "resumeTool", "reviewOperation"].includes(action)) {
        return Effect.try(() => {
          const receipt = fixtures.executions.find((item) => item.id === row.id)
          const step = inputs.get(String(row.id))
          if (!receipt || !step) throw new Error("Missing receipt")
          if (action === "reviewOperation") return { receipt, request: step.request }
          if (action === "resumeTool") {
            if (receipt.state !== "approved" || receipt.source !== "owner") throw new Error("Approval required")
            complete(String(row.id))
            return { receipt, data: { preview: true }, next: null }
          }
          if (row.digest !== receipt.digest || receipt.state !== "pending") throw new Error("Review the latest request")
          Object.assign(receipt, { state: row.action === "approve" ? "approved" : "rejected" })
        })
      }
    }
  }
}
