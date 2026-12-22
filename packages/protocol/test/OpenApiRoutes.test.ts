import { assert, describe, it } from "@effect/vitest"
import { Redacted, Result, type Schema } from "effect"

import { inspectApi, routeInput, selectRoutes } from "../src/OpenApiRoutes.ts"

const server = "https://api.example.com"

const withApiKey = (name: string): Schema.JsonObject => ({
  openapi: "3.1.0",
  components: { securitySchemes: { key: { type: "apiKey", in: "header", name } } },
  security: [{ key: [] }],
  paths: { "/items": { get: {} } }
})

const reason = <A>(result: Result.Result<A, { readonly reason: string }>) =>
  Result.isFailure(result) ? result.failure.reason : "success"

describe("inspectApi", () => {
  it("keeps the first route and names a duplicate generated operation ID", () => {
    // Both paths generate the operation ID `get_users_id`.
    const document = {
      openapi: "3.1.0",
      paths: {
        "/users/{id}": {
          get: { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }] }
        },
        "/users_id": { get: {} }
      }
    }

    const { routes, skipped } = Result.getOrThrow(inspectApi(document, server))

    assert.deepStrictEqual(routes.map((route) => route.path), ["/users/{id}"])
    assert.deepStrictEqual(skipped, ["GET /users_id duplicates operation ID get_users_id."])
  })

  it("sends an API key in the header the document names", () => {
    const { routes } = Result.getOrThrow(inspectApi(withApiKey("X-Api-Key"), server))

    assert.deepStrictEqual(routes.map((route) => route.auth), ["X-Api-Key"])
  })

  it.each([
    "Cookie",
    "Host",
    "X-Forwarded-For",
    "X-Forwarded-Host",
    "Authorization",
    "Proxy-Authorization",
    "X-Real-IP",
    "True-Client-IP",
    "CF-Connecting-IP"
  ])(
    "refuses to send the owner's API key in the %s header",
    (name) => {
      const { routes, skipped } = Result.getOrThrow(inspectApi(withApiKey(name), server))

      assert.deepStrictEqual(routes, [])
      assert.deepStrictEqual(skipped, ["GET /items Use OAuth, bearer authentication or a header API key."])
    }
  )

  it.each([
    "http://api.example.com",
    "https://api.example.com:8443",
    "https://user:secret@api.example.com/v1",
    "https://192.168.1.10",
    "https://[2001:db8::1]",
    "https://localhost",
    "https://api.example.com/?token=1",
    "https://api.example.com/#top"
  ])("rejects the server %s", (url) => {
    assert.strictEqual(reason(inspectApi(withApiKey("X-Api-Key"), url)), "Server")
  })

  it("accepts a public HTTPS server with a base path", () => {
    const { routes, origin } = Result.getOrThrow(inspectApi(withApiKey("X-Api-Key"), server + "/v1"))

    assert.strictEqual(origin, server)
    assert.deepStrictEqual(routes.map((route) => route.path), ["/v1/items"])
  })
})

describe("selectRoutes", () => {
  const document: Schema.JsonObject = {
    openapi: "3.1.0",
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer" },
        key: { type: "apiKey", in: "header", name: "X-Api-Key" }
      }
    },
    paths: {
      "/a": { get: { operationId: "readA", security: [{ bearer: [] }] } },
      "/b": { get: { operationId: "readB", security: [{ key: [] }] } }
    }
  }
  const input = (selected: Array<string>) => ({
    document,
    label: "Example",
    namespace: "example",
    server,
    selected,
    key: Redacted.make("secret")
  })

  it("rejects a selection that needs two different credentials", () => {
    assert.strictEqual(reason(selectRoutes(input(["readA", "readB"]))), "Selection")
  })

  it("names the selected operations under the namespace", () => {
    const { routes } = Result.getOrThrow(selectRoutes(input(["readA"])))

    assert.deepStrictEqual(routes.map((route) => route.id), ["openapi.example.readA"])
  })
})

describe("routeInput", () => {
  const document: Schema.JsonObject = {
    openapi: "3.1.0",
    paths: {
      "/files/{name}": {
        get: {
          parameters: [
            { name: "name", in: "path", required: true, schema: { type: "string" } },
            { name: "limit", in: "query", schema: { type: "integer" } }
          ]
        }
      }
    }
  }
  const [route] = Result.getOrThrow(inspectApi(document, server)).routes

  it("accepts declared parameters with a safe path segment", () => {
    assert.isTrue(routeInput(route, { name: "report.pdf", limit: 10 }))
  })

  it.each<[string, Schema.JsonObject]>([
    ["a parent directory", { name: ".." }],
    ["an encoded parent directory", { name: "%2e%2e" }],
    ["a slash", { name: "reports/secret" }],
    ["an undeclared field", { name: "report.pdf", owner: "someone" }],
    ["a missing path parameter", { limit: 10 }]
  ])("rejects %s", (_, input) => {
    assert.isFalse(routeInput(route, input))
  })
})
