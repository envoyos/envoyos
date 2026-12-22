import { assert, describe, it } from "@effect/vitest"
import type { Schema } from "effect"

import type { toolRelease } from "../src/Integrations.ts"
import { toolSources } from "../src/ToolSources.ts"

const host = "https://api.example.com"

const release = (
  format: typeof toolRelease.Type["format"],
  document: Schema.JsonObject
): typeof toolRelease.Type => ({
  profile: "tools",
  id: "example",
  version: 1,
  format,
  host,
  document,
  tools: [{ name: "read", from: "read", operation: "read" }]
})

const openapi = (paths: Schema.JsonObject, servers: Schema.Json = [{ url: host }]): Schema.JsonObject => ({
  openapi: "3.1.0",
  servers,
  paths
})

describe("toolSources", () => {
  it("reads the operation IDs of an OpenAPI document served from the release host", () => {
    const names = toolSources(release(
      "openapi",
      openapi({
        "/items": { get: { operationId: "listItems" }, post: { operationId: "createItem" } }
      })
    ))

    assert.deepStrictEqual(names && [...names], ["listItems", "createItem"])
  })

  it.each<[string, Schema.JsonObject]>([
    [
      "a server on another host",
      openapi({ "/items": { get: { operationId: "listItems" } } }, [{ url: "https://evil.example" }])
    ],
    ["two servers", openapi({ "/items": { get: { operationId: "listItems" } } }, [{ url: host }, { url: host }])],
    ["a per-path server", openapi({ "/items": { servers: [{ url: host }], get: { operationId: "listItems" } } })],
    ["a per-operation server", openapi({ "/items": { get: { operationId: "listItems", servers: [{ url: host }] } } })],
    [
      "a duplicate operation ID",
      openapi({ "/a": { get: { operationId: "read" } }, "/b": { get: { operationId: "read" } } })
    ],
    ["an operation without an ID", openapi({ "/items": { get: {} } })]
  ])("rejects an OpenAPI document with %s", (_, document) => {
    assert.isUndefined(toolSources(release("openapi", document)))
  })

  it("rejects a GraphQL schema with a duplicate field", () => {
    const document = {
      __schema: {
        queryType: { name: "Query" },
        types: [{ name: "Query", fields: [{ name: "item" }, { name: "item" }] }]
      }
    }

    assert.isUndefined(toolSources(release("graphql", document)))
  })

  it("rejects an MCP tool list with a duplicate name", () => {
    const document = { tools: [{ name: "search", inputSchema: {} }, { name: "search", inputSchema: {} }] }

    assert.isUndefined(toolSources(release("mcp", document)))
  })
})
