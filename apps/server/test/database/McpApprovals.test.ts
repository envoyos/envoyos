import { assert, layer } from "@effect/vitest"
import { decide } from "@envoyos/integrations/executions/Approvals"
import { history } from "@envoyos/integrations/executions/History"
import { review } from "@envoyos/integrations/Review"
import * as Clients from "@envoyos/mcp/Clients"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Predicate, Schema } from "effect"
import { McpClient } from "effect/ai"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { asEditor, listedTool, mutation, withReports } from "../fixtures/McpReports.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("MCP approvals", (it) => {
  it.effect("holds a granted write for approval", () =>
    withReports((scenario) =>
      asEditor(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const tool = yield* listedTool(mutation)
          const input = tool.inputSchema.properties?.input

          // The direct tool advertises the operation's own input, so a client needs no describe call first.
          assert.deepInclude(input, { type: "object", required: ["name"] })
          assert.sameMembers(Object.keys(Predicate.isObject(input) ? input.properties ?? {} : {}), [
            "name",
            "description"
          ])

          const { receipt } = yield* client.callTool({
            tool,
            arguments: { binding: scenario.first.id, key: randomUUID(), input: { name: "Proposed" } },
            schema: Schema.Struct({
              receipt: Schema.Struct({ state: Schema.String, id: Schema.String, approve: Schema.String })
            })
          })

          assert.strictEqual(receipt.state, "pending")
          assert.strictEqual(receipt.approve, "https://console.os.localhost/executions")
        }))
    ).pipe(TestClock.withLive))

  it.effect("sends a granted write at once for a client that may change things", () =>
    withReports((scenario) =>
      asEditor(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const result = yield* client.callTool({
            tool: yield* listedTool(mutation),
            arguments: { binding: scenario.first.id, key: randomUUID(), input: { name: "Review" } }
          })

          assert.containsSubset(result.structuredContent, { receipt: { state: "completed" } })
          assert.lengthOf(scenario.writes, 1)
        }), "allow")
    ))

  it.effect("resumes a program once its write is approved and writes once", () =>
    withReports((scenario) =>
      asEditor(scenario, () =>
        Effect.gen(function*() {
          const { owner, first, writes } = scenario
          const client = yield* McpClient.McpClient
          const code = yield* listedTool("workspace.program")
          const run = client.callTool({
            tool: code,
            arguments: {
              key: randomUUID(),
              steps: [{ operation: mutation, binding: first.id, input: { name: "Review" } }]
            }
          })

          assert.include(JSON.stringify(yield* run), "pending")
          const item = (yield* history(owner.owner)).find((entry) =>
            entry.source === "program" && entry.state === "pending"
          )
          if (!item) return yield* Effect.die("No program receipt")
          yield* decide(owner, item.id, { digest: item.digest, action: "approve" })

          // The program's receipt says it resumes by repeating the program, not through workspace.resume.
          const approvals = yield* client.callTool({ tool: yield* listedTool("workspace.approvals"), arguments: {} })
          assert.deepInclude(approvals.structuredContent, {
            receipts: [{
              id: item.id,
              operation: mutation,
              state: "approved",
              binding: first.id,
              revision: first.revision,
              resume: "program"
            }]
          })

          const resumed = yield* run

          assert.include(JSON.stringify(resumed), item.id)
          assert.include(JSON.stringify(resumed), "\"id\":42")
          assert.deepEqual(yield* run, resumed)
          assert.lengthOf(writes, 1)
          assert.strictEqual((yield* history(owner.owner, item.id))[0].attempts, 1)
        }))
    ))

  it.effect("runs no approved write after its client is revoked", () =>
    withReports((scenario) =>
      asEditor(scenario, (author) =>
        Effect.gen(function*() {
          const { owner, first } = scenario
          const client = yield* McpClient.McpClient
          const tool = yield* listedTool(mutation)
          const request = { tool, arguments: { binding: first.id, key: randomUUID(), input: { name: "Proposed" } } }
          const { receipt } = yield* client.callTool({
            ...request,
            schema: Schema.Struct({ receipt: Schema.Struct({ state: Schema.String, id: Schema.String }) })
          })
          const approval = yield* review(owner, receipt.id)

          yield* decide(owner, receipt.id, { digest: approval.receipt.digest, action: "approve" })
          yield* Clients.revoke(owner, author.client.id, "client")

          const revokedCall = yield* client.callTool(request).pipe(expectFailure({ _tag: "McpClientError" }))
          assert.containsSubset(revokedCall.reason, { _tag: "HttpError", status: 401 })
          assert.strictEqual((yield* history(owner.owner, receipt.id))[0]?.attempts, 0)
        }))
    ).pipe(TestClock.withLive))
})
