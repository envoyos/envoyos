import { assert, it } from "@effect/vitest"
import { Layer } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { apiRoutes } from "../../src/roles/Api.ts"
import { alpha } from "../fixtures/Applications.ts"

const request = (path: string, options?: RequestInit) => new Request("https://api.envoyos.localhost" + path, options)

const server = () =>
  HttpRouter.toWebHandler(
    apiRoutes([alpha], "test-release").pipe(
      Layer.provide(HttpServer.layerServices)
    ),
    { disableLogger: true }
  )

it("exposes only enabled fixtures in the live routes and reference", async () => {
  const { handler, dispose } = server()
  try {
    const example = await handler(request("/alpha/example"))
    assert.deepStrictEqual(await example.json(), { id: "alpha", name: "Alpha", revision: "test-release" })
    assert.strictEqual((await handler(request("/beta/example"))).status, 404)
    const reference = await handler(request("/openapi.json"))
    const spec = await reference.json()
    assert.containsAllKeys(spec.paths, ["/alpha/example"])
    assert.notProperty(spec.paths, "/beta/example")
  } finally {
    await dispose()
  }
})

it("denies owner discovery even if a caller presents an arbitrary credential", async () => {
  const { handler, dispose } = server()
  try {
    const result = await handler(request("/system/applications", { headers: { authorization: "Bearer untrusted" } }))
    assert.strictEqual(result.status, 401)
    assert.deepStrictEqual(await result.json(), { _tag: "Unauthorized" })
  } finally {
    await dispose()
  }
})

it("accepts bounded messages without reflecting invalid payloads in errors", async () => {
  const { handler, dispose } = server()
  try {
    const post = (message: string) => handler(request("/alpha/example", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message })
    }))
    const message = "x".repeat(256)
    assert.deepStrictEqual(await (await post(message)).json(), { id: "alpha", message })
    const rejected = await post(message + "private")
    assert.strictEqual(rejected.status, 400)
    assert.notInclude(await rejected.text(), "private")
  } finally {
    await dispose()
  }
})
