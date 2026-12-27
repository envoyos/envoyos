/**
 * The `integrations` group: accounts, bindings, tools, flows and integrations. Reads answer from the world through
 * `integrationsFixtures`, so the encode test checks what is served. Writes run the connections actions, so they
 * replay after a reload. Sign-in succeeds at once and comes back to Console, where the callback would land.
 * @stability unstable
 * @since 0.0.1
 */
import type { integrations } from "@envoyos/api/Integrations"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { routeInput, selectRoutes } from "@envoyos/protocol/OpenApiRoutes"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import { Effect, Result } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import {
  connectAccount,
  createBinding,
  denySetup,
  disconnectAccount,
  importApi,
  reauthorizeAccount,
  removeBinding,
  renameAccount,
  requestSetup,
  testAccount
} from "../actions/connections.ts"
import { advanceFlows, controlFlow, saveFlow } from "../actions/flows.ts"
import {
  changeSync,
  decideTool,
  proposeTools,
  publishTools,
  resumeTool,
  runTool,
  scheduleSync
} from "../actions/tools.ts"
import { type Account, type Execution, targetLabelOf } from "../world/connections.ts"
import { builtIn, operations as catalogue } from "../world/operations.ts"
import { verifyPublisher } from "../world/publisher.ts"
import type { World } from "../world/World.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

const providers = [
  { id: "openapi", authentication: ["none", "bearer", "header-api-key", "oauth2"], targets: ["server"] },
  { id: "workspace", authentication: ["owner"], targets: ["account"] },
  { id: "google", authentication: ["oauth2"], targets: ["account", "calendar", "tasklist", "file"] },
  { id: "github", authentication: ["oauth2", "api-token"], targets: ["repository"] },
  { id: "vercel", authentication: ["oauth2", "api-token"], targets: ["vercelProject"] },
  { id: "cloudflare", authentication: ["oauth2", "api-token"], targets: ["cloudflareAccount", "zone"] },
  { id: "resend", authentication: ["oauth2", "api-token"], targets: ["account"] },
  { id: "posthog", authentication: ["oauth2", "personal-api-key"], targets: ["project"] },
  { id: "anthropic", authentication: ["api-token"], targets: ["account"] }
]

const connection = ({ environment: _environment, ...account }: Account) => account

const receipt = ({ input: _input, key: _key, ...execution }: Execution) => execution

const sampleData = (operation: string) => ({
  operation,
  items: [{ id: "1", title: "Sample result" }, { id: "2", title: "Another result" }]
})

const searchCatalogue = (current: World, q: string) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)

  return integrationsFixtures.integrations.operations(current).filter((item) => {
    const haystack = [item.name, item.target, item.description, item.risk].join(" ").toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}

// A connection in this world, or `Missing`.
const accountById = (current: World, id: string) =>
  Effect.fromNullishOr(current.connections.accounts.find((item) => item.id === id)).pipe(
    Effect.mapError(() => new Missing({}))
  )

const executionById = (current: World, id: string) =>
  Effect.fromNullishOr(current.connections.executions.find((item) => item.id === id)).pipe(
    Effect.mapError(() => new Missing({}))
  )

// The account a write just created is the newest one.
const newest = (current: World) => current.connections.accounts[0]

// Where the callback of a finished sign-in lands. The provider's own page is outside the preview.
const signedIn = ({ cast }: World, account: string) =>
  location.origin + "/accounts?" + new URLSearchParams({ preview: cast.scenario, oauth: "connected", account })

// A fixed 43-character key, the shape the imported API's client document and callback use.
const clientKey = "previewPreviewPreviewPreviewPreviewPreviewP"

/**
 * What each simulated read of `integrations` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const integrationsFixtures = {
  integrations: {
    // Domain C: observability, intelligence and connections
    providers: () => providers,
    operations: (world) => [...world.connections.imported, ...catalogue],
    connections: (world) => world.connections.accounts,
    registrations: (world) => world.connections.registrations,
    bindings: (world) => world.connections.bindings,
    toolPackages: (world) => world.connections.packages,
    flows: (world) => world.connections.flows,
    history: (world) => world.connections.executions.map(receipt),
    syncs: (world) => world.connections.syncs
  }
} satisfies Testing.Fixtures<typeof integrations, World>

const read = integrationsFixtures.integrations

/**
 * The `integrations` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const integrationsGroup = HttpApiBuilder.group(EnvoyosApi, "integrations", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    providers: () => Effect.succeed(read.providers()),
    operations: ({ query }) => Effect.map(world, (current) => searchCatalogue(current, query.q ?? "")),
    describe: Effect.fnUntraced(function*({ params }) {
      const current = yield* world
      const item = builtIn(params.name)

      if (item) return { name: item.name, input: item.input, output: item.output }

      const route = current.connections.routes.find((item) => item.id === params.name)
      if (!route) return yield* new Missing({})

      // The server describes an imported operation by the document's own parameters.
      return {
        name: params.name,
        input: {
          schema: {
            type: "object",
            properties: route.properties,
            required: route.required,
            additionalProperties: false
          }
        },
        output: { schema: {} }
      }
    }),
    previewOperation: Effect.fnUntraced(function*({ params, payload }) {
      const current = yield* world
      const binding = current.connections.bindings.find((item) => item.id === payload.binding && item.active)

      if (!binding || binding.app !== params.app) return yield* new Missing({})
      if (!binding.operations.includes(payload.operation)) return yield* new Invalid({ field: "operation" })
      // An imported operation accepts only the parameters its document declares.
      const route = current.connections.routes.find((item) => item.id === payload.operation)
      if (route && !routeInput(route, payload.input)) return yield* new Invalid({ field: "input" })

      const today = Math.floor(current.now / 86_400_000) * 86_400_000
      const used =
        current.connections.executions.filter((item) => item.binding === binding.id && item.started >= today).length
      const limit = binding.policy?.dailyCalls

      return {
        provider: binding.provider,
        target: binding.target,
        operation: payload.operation,
        inputFields: Object.keys(payload.input),
        approval: builtIn(payload.operation)?.approval ??
          current.connections.imported.find((item) => item.name === payload.operation)?.approval ?? false,
        dailyRemaining: limit === undefined ? null : Math.max(0, limit - used)
      }
    }),
    resumeOperation: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(resumeTool, payload.receipt)
      const done = yield* executionById(next, payload.receipt)

      return { receipt: receipt(done), data: sampleData(done.operation), next: null }
    }),
    testOperation: Effect.fnUntraced(function*({ params, payload }) {
      const current = yield* world
      const binding = current.connections.bindings.find((item) => item.id === payload.binding)

      if (!binding || binding.app !== params.app) return yield* new Missing({})

      const next = yield* Store.act(
        runTool,
        payload.binding,
        payload.revision,
        payload.operation,
        payload.input,
        payload.key,
        "owner"
      )
      const done = yield* written(next.connections.executions.find((item) => item.key === payload.key))

      return {
        receipt: receipt(done),
        data: done.state === "completed" ? sampleData(done.operation) : null,
        next: null
      }
    }),
    discoverApi: ({ payload }) =>
      Effect.succeed({
        ...payload,
        // The provider's sign-in page is outside the preview, so sign-in lands back on this Console.
        authorization: location.origin + "/accounts",
        callback: "https://api.envoyos.example/integrations/openapi/" + clientKey + "/callback",
        registration: "https://api.envoyos.example/integrations/openapi/" + clientKey + "/client.json",
        metadata: true,
        issuerParameter: true,
        saved: false,
        // The metadata offers refresh tokens, so the owner can ask for offline access.
        scopes: ["read", "offline_access"],
        methods: ["none", "client_secret_basic"],
        resource: payload.origin
      }),
    authorizeApi: Effect.fnUntraced(function*({ payload }) {
      if ("reconnect" in payload) {
        return { url: signedIn(yield* Store.act(reauthorizeAccount, payload.reconnect), payload.reconnect) }
      }

      // The owner signs in at once: the account is imported and Console opens where the callback would land.
      const selected = selectRoutes(payload.source, true)
      if (Result.isFailure(selected)) return yield* new Invalid({ field: "source" })

      const { origin, routes } = selected.success
      const next = yield* Store.act(importApi, payload.source.label, origin, routes, true)

      return { url: signedIn(next, newest(next).id) }
    }),
    importOpenApi: Effect.fnUntraced(function*({ payload }) {
      // The server resolves the selection against the document; the account's target is the API's origin.
      const selected = selectRoutes(payload)
      if (Result.isFailure(selected)) return yield* new Invalid({ field: "selected" })

      const { origin, routes } = selected.success
      const next = yield* Store.act(importApi, payload.label, origin, routes, false)

      return { id: newest(next).id }
    }),
    connections: () => Effect.map(world, read.connections),
    connection: Effect.fnUntraced(function*({ params }) {
      return yield* accountById(yield* world, params.id)
    }),
    registrations: () => Effect.map(world, read.registrations),
    oauth: Effect.fnUntraced(function*({ payload }) {
      const provider = payload.provider ?? "google"
      if (payload.reconnect) {
        return { url: signedIn(yield* Store.act(reauthorizeAccount, payload.reconnect), payload.reconnect) }
      }

      const next = yield* Store.act(connectAccount, provider, payload.label, "", true)

      return { url: signedIn(next, newest(next).id) }
    }),
    workspace: Effect.fnUntraced(function*() {
      const next = yield* Store.act(connectAccount, "workspace", "Workspace", "", false)
      return connection(newest(next))
    }),
    token: Effect.fnUntraced(function*({ payload }) {
      if (payload.reconnect) {
        yield* accountById(yield* world, payload.reconnect)
        const next = yield* Store.act(testAccount, payload.reconnect)

        return connection(yield* accountById(next, payload.reconnect))
      }
      const next = yield* Store.act(connectAccount, payload.provider, payload.label, "", false)

      return connection(newest(next))
    }),
    posthog: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(connectAccount, "posthog", payload.label, payload.origin, false)
      return connection(newest(next))
    }),
    label: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(renameAccount, params.id, payload.label, payload.description)
      return connection(yield* accountById(next, params.id))
    }),
    test: Effect.fnUntraced(function*({ params }) {
      const next = yield* Store.act(testAccount, params.id)
      const account = yield* accountById(next, params.id)

      return { id: account.id, health: account.health, checked: account.checked ?? next.now }
    }),
    disconnect: Effect.fnUntraced(function*({ params }) {
      const next = yield* Store.act(disconnectAccount, params.id)
      return connection(yield* accountById(next, params.id))
    }),
    targets: Effect.fnUntraced(function*({ params, payload }) {
      const account = yield* accountById(yield* world, params.id)
      // An imported API has one target, its server origin, as the server discovers it.
      if (account.provider === "openapi") {
        if (payload.kind !== "server" || !account.origin) return yield* new Invalid({ field: "kind" })
        return { targets: [{ kind: payload.kind, id: account.origin, label: account.origin }], next: null }
      }
      if (payload.kind === "account") {
        return { targets: [{ kind: payload.kind, id: "me", label: account.subject }], next: null }
      }

      return {
        targets: Array.from({ length: 3 }, (_, index) => ({
          kind: payload.kind,
          id: String(12_345_678 + index),
          label: targetLabelOf(account, payload.kind, index),
          // With the per-file Drive scope, only the file the app opened may be changed; the others stay read-only.
          ...account.provider === "google" && payload.kind === "file" && {
            allowedOperations: index === 0
              ? ["google.drive.files.get", "google.drive.files.rename"]
              : ["google.drive.files.get"]
          }
        })),
        next: null
      }
    }),
    bindings: () => Effect.map(world, read.bindings),
    setupAccount: Effect.fnUntraced(function*({ payload }) {
      const current = yield* world
      // Apps send their installation id; the slot belongs to the app's slug.
      const app = current.cast.platform.apps.find((item) => item.id === payload.app)?.slug ?? payload.app
      if ("status" in payload.request) {
        const { status } = payload.request
        const setup = current.connections.setups.find((item) => item.id === status)

        if (!setup) return yield* new Missing({})

        const { app: _app, ...answer } = setup

        return answer
      }
      const next = yield* Store.act(requestSetup, app, payload.request.setup)
      const { app: _app, ...answer } = next.connections.setups[0]

      return answer
    }),
    denySetup: Effect.fnUntraced(function*({ params }) {
      yield* Store.act(denySetup, params.id)
      return { id: params.id }
    }),
    assign: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(createBinding, {
        app: payload.app,
        slot: payload.slot,
        connection: payload.connection,
        kind: payload.kind,
        target: payload.target,
        operations: payload.operations,
        ...payload.policy ? { policy: payload.policy } : {},
        ...payload.revision === undefined ? {} : { revision: payload.revision },
        ...payload.setup ? { setup: payload.setup } : {}
      })
      const { provider: _provider, operations: _operations, targetLabel: _label, ...binding } = yield* written(
        next.connections.bindings.find((item) => item.app === payload.app && item.slot === payload.slot && item.active)
      )

      return binding
    }),
    revoke: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(removeBinding, params.id, payload.revision, payload.operation ?? null)
      const { provider: _provider, operations: _operations, targetLabel: _label, ...binding } = yield* written(
        next.connections.bindings.find((item) => item.id === params.id)
      )

      return binding
    }),
    toolPackages: () => Effect.map(world, read.toolPackages),
    proposeTools: Effect.fnUntraced(function*({ payload }) {
      // The server checks the publisher's signature over the exact descriptor bytes before it reads them.
      yield* verifyPublisher(payload).pipe(Effect.mapError(() => new Invalid({ field: "signature" })))
      const descriptor = yield* Effect.try({
        try: () => JSON.parse(payload.descriptor) as { readonly id?: unknown },
        catch: () => new Invalid({ field: "descriptor" })
      })
      if (typeof descriptor.id !== "string") return yield* new Invalid({ field: "descriptor" })

      const next = yield* Store.act(proposeTools, descriptor.id)

      return { id: next.connections.packages[0].id }
    }),
    publishTools: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(publishTools, payload.id, payload.digest, payload.action)
      return { id: payload.id }
    }),
    flows: () => Effect.map(world, read.flows),
    saveFlow: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(saveFlow, payload.id, payload.name, payload.receipts, payload.trigger, payload.onFailure)
      return { id: payload.id }
    }),
    controlFlow: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(controlFlow, payload.id, payload.action)
      return { id: payload.id }
    }),
    flowInput: Effect.fnUntraced(function*({ params }) {
      const current = yield* world
      const execution = yield* executionById(current, params.id)
      const account = current.connections.accounts.find((item) => item.id === execution.connection)

      return {
        app: execution.app,
        target: execution.target,
        account: account?.label ?? "",
        request: {
          binding: execution.binding,
          revision: execution.revision,
          operation: execution.operation,
          input: execution.input,
          key: execution.key
        }
      }
    }),
    history: () => Effect.map(world, read.history),
    execution: Effect.fnUntraced(function*({ params }) {
      return receipt(yield* executionById(yield* world, params.id))
    }),
    review: Effect.fnUntraced(function*({ params }) {
      const execution = yield* executionById(yield* world, params.id)

      return {
        receipt: receipt(execution),
        request: {
          binding: execution.binding,
          revision: execution.revision,
          operation: execution.operation,
          input: execution.input,
          key: execution.key
        }
      }
    }),
    decide: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(decideTool, params.id, payload.digest, payload.action)
      // A flow waiting on this request resumes on the runner's next pass.
      const next = yield* Store.act(advanceFlows)

      return receipt(yield* executionById(next, params.id))
    }),
    syncs: () => Effect.map(world, read.syncs),
    schedule: Effect.fnUntraced(function*({ params, payload }) {
      const current = yield* world
      const binding = current.connections.bindings.find((item) => item.id === payload.binding)

      if (!binding || binding.app !== params.app) return yield* new Missing({})

      const next = yield* Store.act(
        scheduleSync,
        payload.binding,
        payload.revision,
        payload.operation,
        payload.interval
      )

      return yield* written(
        next.connections.syncs.find((item) => item.binding === payload.binding && item.operation === payload.operation)
      )
    }),
    change: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(changeSync, params.id, payload.action)
      return yield* written(next.connections.syncs.find((item) => item.id === params.id))
    })
  }))
