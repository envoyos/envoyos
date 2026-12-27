/**
 * Runs MCP cases against a running MCP server for a fresh owner with bound PostHog reports.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import * as Bindings from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectToken } from "@envoyos/integrations/connections/Token"
import * as Sync from "@envoyos/integrations/Sync"
import { authorizationRoutes } from "@envoyos/mcp/Authorization"
import { OwnerWait } from "@envoyos/mcp/OwnerWait"
import { server } from "@envoyos/mcp/Server"
import { SystemReads } from "@envoyos/mcp/System"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Effect, Layer, Redacted } from "effect"
import { McpClient, McpProtocol } from "effect/ai"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { Postgres } from "../setup/Postgres.ts"
import { providerReceiver } from "./IntegrationProviders.ts"
import { oauthClient } from "./McpOAuth.ts"

/**
 * The MCP resource URL that issued tokens are bound to.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const audience = "https://mcp.os.localhost/mcp"

/**
 * The report operation that clients are granted.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const operation = "posthog.analytics.summary"

/**
 * The dashboard mutation, which waits for the owner's approval unless the client may change things.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const mutation = "posthog.dashboards.create"

/**
 * Answers EnvoyOS's own tools with the name that was read, so a case can tell that the read was reached.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const systemReads = Layer.succeed(SystemReads, ({ name }) => Effect.succeed({ read: name }))

/**
 * Lets a call that waits for the owner give up after half a second, so a case can see the pending answer.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const shortWait = Layer.succeed(OwnerWait, { silent: "500 millis", reporting: "1 second", every: "100 millis" })

const mcpServices = Effect.fnUntraced(function*(receiver: Effect.Success<ReturnType<typeof providerReceiver>>) {
  const { runtime } = yield* Postgres

  return HttpRouter.serve(
    Layer.merge(
      authorizationRoutes(audience, "https://console.os.localhost"),
      server(audience, receiver.owner.apps, "https://console.os.localhost")
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
    Layer.provideMerge([runtime, receiver.services, systemReads, shortWait])
  )
})

// Connects a fresh owner's provider account, discovers its projects, binds reports for targets 11 and 22 to alpha and
// syncs one report of target 11. `app` is the id the Notes installation gets if a case installs it.
const reportScenario = Effect.fnUntraced(function*(receiver: Effect.Success<ReturnType<typeof providerReceiver>>) {
  const { owner, key, origin } = receiver
  const url = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address + "/mcp"))
  const app = InstallationId.make(randomUUID())
  const { connect, post, tokens } = yield* oauthClient(url, audience, owner, app)
  const account = yield* connectToken(owner, { origin, key: Redacted.make(key), label: "Metrics" })

  yield* discoverTargets(owner, account.id, "project")

  const bind = (target: string, app = "alpha") =>
    Bindings.assign(owner, {
      app,
      slot: "report-" + target,
      environment: "development",
      kind: "project",
      connection: account.id,
      target,
      operations: [operation, mutation]
    })

  const first = yield* bind("11")
  const other = yield* bind("22")
  const scope = { binding: first.id, revision: first.revision, operation }
  const grant = { ...scope, target: first.target }
  const report = yield* Sync.create(owner, "alpha", { ...scope, input: {}, interval: 60000 })

  yield* Sync.tick(owner.apps)

  return { ...receiver, url, app, connect, post, tokens, account, bind, first, other, grant, report }
})

/**
 * The owner, accounts, bindings and OAuth client a case starts from.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export type Scenario = Effect.Success<ReturnType<typeof reportScenario>>

/**
 * A connected client and its tokens.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export type Issued = Effect.Success<ReturnType<Scenario["connect"]>>

/**
 * Runs `test` against a running MCP server for a fresh owner with bound reports.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const withReports = Effect.fnUntraced(function*<A, E, R>(test: (scenario: Scenario) => Effect.Effect<A, E, R>) {
  const receiver = yield* providerReceiver("unused")

  return yield* reportScenario(receiver).pipe(
    Effect.flatMap(test),
    Effect.provide(yield* mcpServices(receiver))
  )
})

/**
 * Describes a client granted the alpha report, prompts and resources.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const reportsGrant = (scenario: Scenario) => ({
  discovery: "direct" as const,
  scopes: [{ app: "alpha", prompts: true, resources: true }],
  ongoing: true,
  grants: [{ ...scenario.grant, app: "alpha" }]
})

/**
 * Runs `test` as a client granted the alpha report, prompts and resources. Each request sends `access.token`, so a
 * case can switch to a renewed token.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const asReportsClient = Effect.fnUntraced(function*<A, E, R>(
  scenario: Scenario,
  test: (issued: Issued, access: { token: string }) => Effect.Effect<A, E, R>
) {
  const issued = yield* scenario.connect(reportsGrant(scenario))
  const access = { token: issued.token }

  return yield* test(issued, access).pipe(
    Effect.provide(
      McpClient.layerHttp({ protocol: McpProtocol.v2025_11_25, name: "reports", version: "0.0.1", url: scenario.url })
        .pipe(Layer.provide(FetchHttpClient.layer))
    ),
    Effect.provideService(FetchHttpClient.Fetch, (input, init) => {
      const headers = new Headers(init?.headers)
      headers.set("authorization", "Bearer " + access.token)
      return fetch(input, { ...init, headers })
    })
  )
})

/**
 * Finds `name` among the tools the current MCP client lists, or dies.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const listedTool = Effect.fnUntraced(function*(name: string) {
  const tool = (yield* (yield* McpClient.McpClient).listTools()).find((item) => item.name === name)
  if (!tool) return yield* Effect.die("Missing tool " + name)

  return tool
})

/**
 * Runs `test` as a client granted only the alpha dashboard mutation, which it must ask for unless `changes` allows it.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const asEditor = Effect.fnUntraced(function*<A, E, R>(
  scenario: Scenario,
  test: (author: Issued) => Effect.Effect<A, E, R>,
  changes: "allow" | "ask" = "ask"
) {
  const author = yield* scenario.connect({
    discovery: "direct",
    scopes: [{ app: "alpha", prompts: false, resources: false }],
    ongoing: true,
    grants: [{ ...scenario.grant, app: "alpha", operation: mutation }],
    changes
  })

  return yield* test(author).pipe(Effect.provide(
    McpClient.layerHttp({
      protocol: McpProtocol.v2026_07_28,
      name: "editor",
      version: "0.0.1",
      url: scenario.url,
      headers: { authorization: "Bearer " + author.token }
    }).pipe(Layer.provide(FetchHttpClient.layer))
  ))
})
