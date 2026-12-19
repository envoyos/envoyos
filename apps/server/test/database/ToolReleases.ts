/**
 * Signed release upgrades with the delegated HTTP client.
 * @stability unstable
 * @since 0.0.1
 */
import { assert } from "@effect/vitest"
import { signingBytes } from "@envoyos/applications/Release"
import type { Principal } from "@envoyos/integrations/Authority"
import * as Packages from "@envoyos/integrations/ToolPackages"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Schema } from "effect"
import { McpClient } from "effect/ai"
import { generateKeyPairSync, sign } from "node:crypto"

/** @internal */
export const verifyReleases = Effect.fnUntraced(function*(owner: Principal, operation: string) {
  const client = yield* McpClient.McpClient
  const tools = yield* client.listTools()
  const propose = tools.find((t) => t.name === "workspace.propose")
  if (!propose) return yield* Effect.die("Missing tool release submission")
  const keys = generateKeyPairSync("ed25519")
  const signed = (version: number, format: string, document: Schema.JsonObject, pair = keys) => {
    const descriptor = JSON.stringify({
      profile: "tools",
      id: "metrics",
      version,
      format,
      host: "https://us.posthog.com",
      document,
      tools: [{ name: "daily", from: "daily", operation }]
    })
    return {
      descriptor,
      publicKey: pair.publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
      signature: sign(null, signingBytes(descriptor), pair.privateKey).toString("base64url")
    }
  }
  const mcp = { tools: [{ name: "daily", inputSchema: { type: "object" } }] }
  const original = signed(1, "mcp", mcp)
  const proposed = yield* client.callTool({
    tool: propose,
    arguments: original,
    schema: Schema.Struct({ id: Schema.String })
  })
  const activate = Effect.fnUntraced(function*(id: string) {
    const row = (yield* Packages.list(owner)).find((p) => p.id === id)
    if (!row) return yield* Effect.die("Missing proposal")
    const action = { id, digest: row.digest, action: "activate" as const }
    yield* Packages.publish({ ...owner, fresh: false }, action).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
    return yield* Packages.publish(owner, action)
  })
  assert.isEmpty(yield* Packages.aliases(owner))
  yield* activate(proposed.id)
  assert.strictEqual((yield* Packages.aliases(owner))[0].name, "tools.metrics.v1.daily")
  yield* Packages.propose(owner, { ...original, descriptor: original.descriptor + " " }).pipe(
    expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
  )
  yield* Packages.propose(owner, signed(2, "mcp", { tools: [] })).pipe(
    expectFailure({ _tag: "IntegrationError", reason: "Denied" })
  )
  const forged = yield* Packages.propose(owner, signed(2, "mcp", mcp, generateKeyPairSync("ed25519")))
  yield* activate(forged.id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
  const apiDoc = {
    openapi: "3.1.0",
    servers: [{ url: "https://us.posthog.com" }],
    paths: { "/summary": { get: { operationId: "daily" } } }
  }
  yield* Packages.propose(owner, signed(2, "openapi", { ...apiDoc, servers: [{ url: "https://other.example" }] })).pipe(
    expectFailure({ _tag: "IntegrationError", reason: "Denied" })
  )
  yield* activate((yield* Packages.propose(owner, signed(2, "openapi", apiDoc))).id)
  const gql = {
    data: { __schema: { queryType: { name: "Query" }, types: [{ name: "Query", fields: [{ name: "daily" }] }] } }
  }
  yield* activate((yield* Packages.propose(owner, signed(3, "graphql", gql))).id)
  assert.deepEqual((yield* Packages.aliases(owner)).map((t) => t.name), ["tools.metrics.v3.daily"])
})
