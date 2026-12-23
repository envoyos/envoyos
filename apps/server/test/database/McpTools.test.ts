import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { connections } from "@envoyos/integrations/Schema"
import * as Clients from "@envoyos/mcp/Clients"
import { clients } from "@envoyos/mcp/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { McpClient, McpSchema } from "effect/ai"
import { randomUUID } from "node:crypto"

import {
  asReportsClient,
  listedTool,
  mutation,
  operation,
  reportsGrant,
  type Scenario,
  withReports
} from "../fixtures/McpReports.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { Postgres } from "../setup/Postgres.ts"
import { verifyReleases } from "./ToolReleases.ts"

const programStep = (scenario: Scenario) => ({
  binding: scenario.first.id,
  operation,
  input: {},
  path: ["results"],
  where: { path: [], equals: "11" },
  take: 1
})

const programInput = (scenario: Scenario) => {
  const step = programStep(scenario)

  return { key: randomUUID(), steps: [step, { ...step, path: ["results"], map: [] }] }
}

layer(Postgres.layer, { timeout: "90 seconds" })("MCP tools", (it) => {
  it.effect("refuses a request in an older MCP protocol version", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const issued = yield* scenario.connect(reportsGrant(scenario))

        const response = yield* Effect.tryPromise(() =>
          fetch(scenario.url, {
            method: "POST",
            headers: {
              authorization: "Bearer " + issued.token,
              "mcp-protocol-version": "2025-06-18",
              accept: "application/json, text/event-stream",
              "content-type": "application/json"
            },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })
          })
        )

        assert.strictEqual(response.status, 400)
      })
    ))

  it.effect("lists only the granted report, prompts and resources in one session", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient

          const tools = yield* client.listTools()

          assert.deepEqual(tools.filter((tool) => tool.name.startsWith("posthog.")).map((tool) => tool.name), [
            operation
          ])
          assert.strictEqual((yield* client.listPrompts())[0]?.name, "summarize")
          assert.strictEqual((yield* client.listResources())[0]?.uri, "workspace://reports")
          assert.lengthOf((yield* Clients.sessions(scenario.owner.owner)).items, 1)
        }))
    ))

  // A static app removed from config drops alone, as a removed installation does, instead of revoking the client.
  it.effect("keeps serving a client after one of its static apps leaves the configuration", () =>
    withReports((scenario) =>
      asReportsClient(scenario, (issued) =>
        Effect.gen(function*() {
          const db = yield* Database
          const client = yield* McpClient.McpClient
          const [row] = yield* db.select({ scopes: clients.scopes }).from(clients).where(
            eq(clients.id, issued.client.id)
          )

          yield* db.update(clients).set({
            scopes: [...row.scopes, { app: "retired", prompts: false, resources: false }]
          }).where(eq(clients.id, issued.client.id))

          assert.include((yield* client.listTools()).map((tool) => tool.name), operation)
        }))
    ))

  it.effect("calls the granted report for its binding", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const summary = yield* listedTool(operation)

          const result = yield* client.callTool({
            schema: Schema.Struct({ data: Schema.JsonObject }),
            tool: summary,
            arguments: { binding: scenario.first.id, key: randomUUID(), input: {} }
          })

          assert.deepEqual(result.data, { results: ["11"] })
          // One call from the report sync and one from this case.
          assert.deepEqual(scenario.reports, ["11", "11"])
        }))
    ))

  it.effect("runs a program over the granted report and replays it by key", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const code = yield* listedTool("workspace.program")
          const run = client.callTool({
            tool: code,
            arguments: programInput(scenario),
            schema: Schema.Struct({ data: Schema.Json, receipts: Schema.Array(Schema.String) })
          })

          const done = yield* run

          assert.deepEqual(done.data, ["11"])
          assert.lengthOf(done.receipts, 2)
          assert.deepEqual(yield* run, done)
          // One call from the report sync and one per program step; the replay calls nothing.
          assert.deepEqual(scenario.reports, ["11", "11", "11"])
        }))
    ))

  // A failure inside the provider call may follow dispatch, so it must not read as a refusal.
  it.effect("records a program that loses its execution table as failed, not denied", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const code = yield* listedTool("workspace.program")

          const lost = yield* withoutTable(
            "integrations.executions",
            client.callTool({ tool: code, arguments: programInput(scenario) })
          )

          assert.isTrue(lost.isError)
          const states = (yield* Clients.history(scenario.owner.owner)).items
            .filter((row) => row.operation === "workspace.program").map((row) => row.state)
          assert.deepEqual(states, ["failed"])
        }))
    ))

  it.effect("refuses a reused key, another binding, a prototype path, code and more than eight steps", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const code = yield* listedTool("workspace.program")
          const step = programStep(scenario)
          const args = programInput(scenario)
          yield* client.callTool({ tool: code, arguments: args })

          for (
            const bad of [
              { ...args, steps: [step] },
              { key: randomUUID(), steps: [{ ...step, binding: scenario.other.id }] },
              { key: randomUUID(), steps: [{ ...step, path: ["constructor"] }] },
              { key: randomUUID(), steps: [{ ...step, code: "process.env" }] },
              { key: randomUUID(), steps: Array.from({ length: 9 }, () => step) }
            ]
          ) {
            const refused = yield* client.callTool({ tool: code, arguments: bad })
            assert.isTrue(refused.isError)
          }
        }))
    ))

  it.effect("activates only tool releases signed by the first key for the bound host", () =>
    withReports((scenario) => asReportsClient(scenario, () => verifyReleases(scenario.owner, operation))))

  it.effect("reads a synced report as a resource", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient

          const content = yield* client.readResource({ uri: "workspace://reports/" + scenario.report.id })

          assert.include(JSON.stringify(content.contents), "11")
        }))
    ))

  it.effect("denies an ungranted operation and a binding of another account", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const summary = yield* listedTool(operation)
          const write = new McpSchema.Tool({ name: mutation, inputSchema: { type: "object" } })

          const forbidden = yield* client.callTool({
            tool: write,
            arguments: { binding: scenario.first.id, key: randomUUID(), input: { name: "Proposed" } }
          })
          const crossAccount = yield* client.callTool({
            tool: summary,
            arguments: { binding: scenario.other.id, key: randomUUID(), input: {} }
          })

          // Grant refusals stay generic, so a client cannot probe for operations or bindings.
          assert.strictEqual(forbidden.isError, true)
          assert.strictEqual(crossAccount.isError, true)
          assert.deepStrictEqual(forbidden.content, crossAccount.content)
          assert.deepStrictEqual(forbidden.content, [{ type: "text", text: "Operation unavailable" }])
          assert.lengthOf(
            (yield* Clients.history(scenario.owner.owner)).items.filter((row) => row.state === "denied"),
            2
          )
          assert.deepEqual(scenario.reports, ["11"])
        }))
    ))

  // A provider cooldown fails the call before any request leaves. It is a failure, not a grant denial.
  it.effect("fails a call during a provider cooldown without calling the provider", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const db = yield* Database
          const client = yield* McpClient.McpClient
          const summary = yield* listedTool(operation)
          yield* db.update(connections).set({ cooldown: Date.UTC(2100, 0, 1) }).where(
            eq(connections.id, scenario.account.id)
          )

          const limited = yield* client.callTool({
            tool: summary,
            arguments: { binding: scenario.first.id, key: randomUUID(), input: {} }
          })

          assert.strictEqual(limited.isError, true)
          assert.deepStrictEqual(limited.content, [{ type: "text", text: "Rate limited. Retry after 86400 seconds." }])
          assert.deepEqual(
            (yield* Clients.history(scenario.owner.owner)).items.filter((row) => row.operation === operation).map((
              row
            ) => row.state),
            ["failed"]
          )
          assert.deepEqual(scenario.reports, ["11"])
        }))
    ))

  it.effect("refuses MCP access for an app whose MCP capability is blocked", () =>
    withReports((scenario) =>
      asReportsClient(scenario, () =>
        Effect.gen(function*() {
          const db = yield* Database
          const client = yield* McpClient.McpClient

          // The block applies to every owner's alpha, so it must not outlive this case.
          const blocked = yield* db.insert(blockedCapabilities).values({ app: "alpha", capability: "mcp" }).pipe(
            Effect.andThen(
              client.readResource({ uri: "workspace://reports/" + scenario.report.id }).pipe(
                expectFailure({ _tag: "McpClientError" })
              )
            ),
            Effect.ensuring(
              db.delete(blockedCapabilities).where(eq(blockedCapabilities.app, "alpha")).pipe(
                Effect.orDie
              )
            )
          )

          assert.containsSubset(blocked.reason, { _tag: "HttpError", status: 403 })
        }))
    ))
})
