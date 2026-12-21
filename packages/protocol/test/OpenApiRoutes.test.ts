import { assert, describe, it } from "@effect/vitest"
import { Result } from "effect"

import { inspectApi } from "../src/OpenApiRoutes.ts"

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

    const { routes, skipped } = Result.getOrThrow(inspectApi(document, "https://api.example.com"))

    assert.deepStrictEqual(routes.map((route) => route.path), ["/users/{id}"])
    assert.deepStrictEqual(skipped, ["GET /users_id duplicates operation ID get_users_id."])
  })
})
