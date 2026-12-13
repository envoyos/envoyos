import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Connections from "@envoyos/integrations/Connections"
import * as Executions from "@envoyos/integrations/Executions"
import { review } from "@envoyos/integrations/Review"
import * as Sync from "@envoyos/integrations/Sync"
import * as Clients from "@envoyos/mcp/Clients"
import { server } from "@envoyos/mcp/Server"
import { TOOL_NAMES, WRITE_TOOLS } from "@envoyos/tide-domain/tools/Toolkit"
import { eq } from "drizzle-orm"
import { ConfigProvider, Effect, Layer, Redacted, Schema } from "effect"
import { McpClient, McpProtocol, McpSchema } from "effect/ai"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { WorkflowEngine } from "effect/workflow"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { endpoint } from "../../src/modules/mcp/Http.ts"
import { TideMcpLive } from "../../src/modules/mcp/Tide.ts"
import { tideServices } from "../../src/modules/tide/Runtime.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { Postgres } from "../setup/Postgres.ts"

const audience = "https://mcp.os.localhost/mcp"

const operation = "posthog.analytics.summary"

const mutation = "posthog.dashboards.create"

layer(Postgres.layer, { timeout: "90 seconds" })("MCP access", (it) => {
  it.effect("limits discovery, invocation and report reads to current client grants", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const { owner, key, origin, services, reports } = yield* providerReceiver("unused")
    const api = HttpRouter.serve(server(audience, owner.apps), { disableListenLog: true, disableLogger: true }).pipe(
      Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
      Layer.provideMerge([runtime, services])
    )

    yield* Effect.gen(function*() {
      const url = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address + "/mcp"))
      const account = yield* Connections.connectToken(owner, { origin, key: Redacted.make(key), label: "Metrics" })

      yield* Connections.discoverTargets(owner, account.id, "project")

      const bind = (target: string, app = "alpha") => Bindings.assign(owner, {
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

      const issued = yield* Clients.issue(owner, audience, {
        name: "Analytics",
        discovery: "direct",
        scopes: [{ app: "alpha", prompts: true, resources: true }],
        lifetime: 3600,
        grants: [{ ...grant, app: "alpha" }]
      })

      const clientLayer = McpClient.layerHttp({
        protocol: McpProtocol.v2025_11_25,
        name: "reports",
        version: "0.0.1",
        url,
        headers: { authorization: "Bearer " + issued.token }
      }).pipe(Layer.provide(FetchHttpClient.layer))

      yield* Effect.gen(function*() {
        const client = yield* McpClient.McpClient
        const tools = yield* client.listTools()
        const summary = tools.find((tool) => tool.name === operation)

        if (!summary) return yield* Effect.die("Missing delegated report")

        assert.strictEqual(tools.filter((tool) => tool.name.startsWith("posthog.")).length, 1)
        assert.strictEqual((yield* client.listPrompts())[0]?.name, "summarize")
        assert.strictEqual((yield* client.listResources())[0]?.uri, "workspace://reports")
        assert.lengthOf(yield* Clients.sessions(owner.owner), 1)

        const result = yield* client.callTool({
          schema: Schema.Struct({ data: Schema.JsonObject }),
          tool: summary,
          arguments: { binding: first.id, key: randomUUID(), input: {} }
        })

        assert.deepEqual(result.data, { results: ["11"] })

        const uri = "workspace://reports/" + report.id
        const content = yield* client.readResource({ uri })

        assert.include(JSON.stringify(content.contents), "11")

        const write = new McpSchema.Tool({ name: mutation, inputSchema: { type: "object" } })

        const forbidden = yield* client.callTool({
          tool: write,
          arguments: { binding: first.id, key: randomUUID(), input: { name: "Proposed" } }
        })
        const crossAccount = yield* client.callTool({
          tool: summary,
          arguments: { binding: other.id, key: randomUUID(), input: {} }
        })

        assert.strictEqual(forbidden.isError, true)
        assert.strictEqual(crossAccount.isError, true)
        assert.strictEqual((yield* Clients.history(owner.owner)).filter((row) => row.state === "denied").length, 2)
        assert.deepEqual(reports, ["11", "11"])

        const db = yield* Database
        yield* db.insert(blockedCapabilities).values({ app: "alpha", capability: "mcp" })
        assert.isTrue(yield* Effect.isFailure(client.readResource({ uri })))
        yield* db.delete(blockedCapabilities).where(eq(blockedCapabilities.app, "alpha"))

        yield* Clients.revoke(owner, issued.client.id, "client")

        assert.isTrue(yield* Effect.isFailure(client.readResource({ uri })))
        assert.isTrue(
          (yield* Clients.history(owner.owner)).some((item) => item.operation === "access" && item.state === "denied")
        )
      }).pipe(Effect.provide(clientLayer))

      const second = yield* bind("22", "beta")
      const multi = {
        name: "Workspace",
        discovery: "dynamic" as const,
        lifetime: 3600,
        scopes: ["alpha", "beta"].map((app) => ({ app, resources: app === "beta", prompts: false })),
        grants: [
          { ...grant, app: "alpha" },
          { app: "beta", binding: second.id, revision: second.revision, target: second.target, operation }
        ]
      }
      const workspace = yield* Clients.issue(owner, audience, multi)
      assert.sameMembers((yield* Clients.tools(owner.owner, owner.apps, workspace.client.id)).map((t) => t.app), [
        "alpha",
        "beta"
      ])
      assert.isTrue(
        yield* Effect.isFailure(Clients.issue(owner, audience, { ...multi, scopes: multi.scopes.slice(1) }))
      )
      assert.isTrue(
        yield* Effect.isFailure(
          Clients.issue(owner, audience, {
            ...multi,
            grants: multi.grants.map((g) => ({ ...g, app: g.app === "alpha" ? "beta" : "alpha" }))
          })
        )
      )
      const author = yield* Clients.issue(owner, audience, {
        name: "Dashboard editor",
        discovery: "direct",
        scopes: [{ app: "alpha", prompts: false, resources: false }],
        lifetime: 3600,
        grants: [{ ...grant, app: "alpha", operation: mutation }]
      })

      const modern = McpClient.layerHttp({
        protocol: McpProtocol.v2026_07_28,
        name: "editor",
        version: "0.0.1",
        url,
        headers: { authorization: "Bearer " + author.token }
      }).pipe(Layer.provide(FetchHttpClient.layer))

      yield* Effect.gen(function*() {
        const client = yield* McpClient.McpClient
        const tools = yield* client.listTools()
        const tool = tools.find((item) => item.name === mutation)

        if (!tool) return yield* Effect.die("Missing dashboard action")

        assert.isEmpty(yield* client.listResources())
        assert.isEmpty(yield* client.listPrompts())
        assert.isFalse(tools.some((item) => item.name === "workspace.resources"))

        const request = { tool, arguments: { binding: first.id, key: randomUUID(), input: { name: "Proposed" } } }
        const { receipt } = yield* client.callTool({
          ...request,
          schema: Schema.Struct({ receipt: Schema.Struct({ state: Schema.String, id: Schema.String }) })
        })

        assert.strictEqual(receipt.state, "pending")

        const approval = yield* review(owner, receipt.id)

        yield* Executions.decide(owner, receipt.id, { digest: approval.receipt.digest, action: "approve" })
        yield* Clients.revoke(owner, author.client.id, "client")

        assert.isTrue(yield* Effect.isFailure(client.callTool(request)))
        assert.strictEqual((yield* Executions.history(owner.owner, receipt.id))[0]?.attempts, 0)
      }).pipe(Effect.provide(modern))
    }).pipe(Effect.provide(api))
  }))

  it.effect("enforces Tide access at discovery and invocation on the same MCP transport", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const { owner, services } = yield* providerReceiver("unused")
    const config = yield* serverConfig.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({}))))
    const actor = { ...owner, apps: ["tide"] }
    const api = HttpRouter.serve(endpoint(config), { disableListenLog: true, disableLogger: true }).pipe(
      Layer.provide(TideMcpLive),
      Layer.provide(tideServices(config)),
      Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
      Layer.provideMerge([runtime, services, NodeServices.layer, WorkflowEngine.layerMemory])
    )

    yield* Effect.gen(function*() {
      const url = yield* HttpServer.addressFormattedWith((address) => Effect.succeed(address + "/mcp"))
      const scope = { app: "tide", resources: false, prompts: false }
      const request = { name: "Editor", discovery: "direct" as const, scopes: [scope], grants: [], lifetime: 3600 }

      assert.isTrue(yield* Effect.isFailure(Clients.issue(actor, audience, request, ["tide"])))
      assert.isTrue(
        yield* Effect.isFailure(
          Clients.issue(owner, audience, { ...request, scopes: [{ ...scope, native: "write" }] }, ["tide"])
        )
      )

      for (const native of ["read", "write"] as const) {
        const write = native === "write"
        const issued = yield* Clients.issue(actor, audience, {
          ...request,
          scopes: [{ app: "tide", native, prompts: write, resources: write }]
        }, ["tide"])

        assert.strictEqual(issued.client.scopes[0]?.native, native)

        const transport = McpClient.layerHttp({
          protocol: McpProtocol.v2025_11_25,
          name: "editor",
          version: "0.0.1",
          url,
          headers: { authorization: "Bearer " + issued.token }
        }).pipe(Layer.provide(FetchHttpClient.layer))

        yield* Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const tools = yield* client.listTools()
          const names = TOOL_NAMES.filter((name) => write || !WRITE_TOOLS.includes(name))

          assert.sameMembers(tools.map(({ name }) => name), [...names])
          assert.lengthOf(yield* client.listPrompts(), write ? 3 : 0)
          assert.lengthOf(yield* client.listResources(), write ? 6 : 0)

          if (write) {
            const skill = yield* client.readResource({ uri: "tide://skills/tide-chat" })
            assert.include(JSON.stringify(skill.contents), "tide_cycle_start")
          }
          const memory = tools.find((tool) => tool.name === "tide_memory_list")
          if (!memory) return yield* Effect.die("Missing Tide memory read")

          const entries = yield* client.callTool({ tool: memory, arguments: {} })
          assert.include(JSON.stringify(entries.content), "items")

          const start = client.callTool({
            tool: new McpSchema.Tool({ name: "tide_cycle_start", inputSchema: { type: "object" } }),
            arguments: { trigger: "manual" }
          })

          if (write) {
            const result = yield* start
            assert.include(JSON.stringify(result.content), "cycle_")
            const resource = yield* client.readResource({ uri: "tide://rules/safety" })
            assert.include(JSON.stringify(resource.contents), "tide")
          } else {
            assert.isTrue(yield* Effect.isFailure(start))
          }
          const history = yield* Clients.history(actor.owner)
          assert.isTrue(
            history.some((item) =>
              item.client === issued.client.id && item.operation === "tide_cycle_start" &&
              item.state === (write ? "returned" : "denied")
            )
          )
          yield* Clients.revoke(actor, issued.client.id, "client")
          assert.isTrue(yield* Effect.isFailure(client.listTools()))
        }).pipe(Effect.provide(transport))
      }
    }).pipe(Effect.provide(api))
  }))
})
