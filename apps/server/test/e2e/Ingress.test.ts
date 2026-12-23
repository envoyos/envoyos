/**
 * Tests the ingress: origin prefixes, public installation data, Google callbacks and Home access.
 */
import { NodeHttpClient, NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { platformVersion } from "@envoyos/protocol/Version"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Effect, FileSystem, Layer, Schedule, Stream } from "effect"
import { FetchHttpClient, HttpBody, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { createServer } from "node:http"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { localTransfers } from "../../src/modules/storage/LocalTransfers.ts"
import { ingress } from "../../src/platform/http/Ingress.ts"
import { alpha, beta, domain } from "../fixtures/Applications.ts"
import { serverServices } from "../fixtures/ServerServices.ts"
import { http } from "../setup/Http.ts"

const api = "api." + domain
const origin = "https://" + alpha.host

it.effect("allows each browser origin only on its own prefix and proxies only opted-in hosts", () =>
  Effect.gen(function*() {
    const client = yield* http()
    const send = (host: string, origin: string, path: string, method: "OPTIONS" | "GET" = "GET") =>
      client.execute(HttpClientRequest.make(method)(path, { headers: { host, origin } }))

    const approved = yield* send(api, origin, "/alpha/example", "OPTIONS")
    assert.strictEqual(approved.status, 204)
    assert.strictEqual(approved.headers["access-control-allow-origin"], origin)

    const denied = yield* send(api, origin, "/beta/example")
    assert.strictEqual(denied.status, 403)
    assert.isUndefined(denied.headers["access-control-allow-origin"])

    assert.strictEqual((yield* send(alpha.host, origin, "/alpha/example")).status, 403)
    assert.strictEqual((yield* send(beta.host, "https://" + beta.host, "/beta/example")).status, 200)
    assert.strictEqual((yield* send("other." + domain, origin, "/alpha/example")).status, 403)
  }))

it.effect("serves public installation data to any origin without credentials", () =>
  Effect.gen(function*() {
    const client = yield* http()
    const result = yield* client.get("/public/installation.json", {
      headers: { host: api, origin: "chrome-extension://abc" }
    })

    assert.strictEqual(result.status, 200)
    assert.strictEqual(result.headers["access-control-allow-origin"], "*")
    assert.isUndefined(result.headers["access-control-allow-credentials"])
    assert.notInclude(result.headers.vary ?? "", "Origin")
  }))

it.effect("returns incomplete Google callbacks to Console without reflecting provider input", () =>
  Effect.gen(function*() {
    const client = yield* http()
    const result = yield* client.execute(HttpClientRequest.get("/integrations/google/callback?code=private", {
      headers: { host: api }
    }))
    assert.strictEqual(result.status, 302)
    assert.strictEqual(result.headers.location, "https://console." + domain + "/accounts?google=expired")
    assert.strictEqual(result.headers["referrer-policy"], "no-referrer")
    assert.strictEqual(result.headers["cache-control"], "no-store")
  }))

it.effect("limits Home access to its configured origin and selected system routes", () => Effect.gen(function*() {
  const client = yield* http("", undefined, "all", { OS_HOME_SUBDOMAIN: "home", HTTPS_PORT: "8443" })
  const host = "api.os.localhost:8443"
  const origin = "https://home.os.localhost:8443"
  const preflight = (path: string, source: string) =>
    client.execute(HttpClientRequest.options(path, { headers: { host, origin: source } }))

  assert.strictEqual((yield* preflight("/system/bootstrap/console", origin)).status, 403)
  const launch = yield* client.execute(HttpClientRequest.get("/system/bootstrap/home", { headers: { host, origin } }))
  assert.strictEqual(launch.status, 401)
  assert.strictEqual(launch.headers["cache-control"], "private, no-store")

  for (
    const path of [
      "/system/home/widget",
      "/system/ai/widget",
      "/system/live?resource=widget",
      "/system/intents/0b9f2a63-3c1d-4f6e-9a57-2d8e4b1c7f30",
      "/system/intents/0b9f2a63-3c1d-4f6e-9a57-2d8e4b1c7f30/dispatch",
      "/system/intents/capture",
      "/system/home/handlers",
      "/system/operations/run",
      "/system/search",
      "/system/activity",
      "/system/notifications/push-key",
      "/system/notifications/push",
      "/system/notifications/channels",
      "/system/notifications/test",
      "/system/notifications/channels/0b9f2a63-3c1d-4f6e-9a57-2d8e4b1c7f30/disable",
      "/system/telemetry/browser"
    ]
  ) {
    assert.strictEqual((yield* preflight(path, origin)).status, 204)
    assert.strictEqual((yield* preflight(path, "https://os.localhost:8443")).status, 403)
  }
  for (
    const path of [
      "/system/live",
      "/system/live?resource=widget&resource=job",
      "/system/ai/filters",
      "/system/overview/summary",
      "/system/intents/0b9f2a63-3c1d-4f6e-9a57-2d8e4b1c7f30/cancel"
    ]
  ) {
    assert.strictEqual((yield* preflight(path, origin)).status, 403)
  }

  const allowed = yield* preflight("/system/home", origin)
  assert.strictEqual(allowed.status, 204)
  assert.strictEqual(allowed.headers["access-control-allow-origin"], origin)
  assert.strictEqual((yield* preflight("/system/home", "https://os.localhost:8443")).status, 403)
  assert.strictEqual((yield* preflight("/system/home", "https://home.os.localhost")).status, 403)
  assert.strictEqual((yield* preflight("/system/applications", origin)).status, 403)

  for (const path of ["/system/wallpapers", "/system/wallpapers/remove"]) {
    assert.strictEqual((yield* preflight(path, origin)).status, 204)
    assert.strictEqual((yield* preflight(path, "https://console.os.localhost:8443")).status, 403)
    assert.strictEqual((yield* client.post(path, { headers: { host, origin } })).status, 401)
  }

  const unsigned = yield* client.post("/system/wallpapers", {
    headers: { host, origin },
    body: HttpBody.uint8Array(new Uint8Array(65537), "application/zip")
  })

  assert.strictEqual(unsigned.status, 413)
  assert.strictEqual((yield* preflight("/system/wallpapers/other", origin)).status, 403)
  assert.strictEqual((yield* preflight("/system/applications", "https://console.os.localhost:8443")).status, 204)
}))

it.effect("admits a payload at the byte limit and rejects the next byte", () => Effect.gen(function*() {
  const client = yield* http()
  const post = (body: string) =>
    client.post("/alpha/example", { headers: { host: api, origin }, body: HttpBody.text(body, "application/json") })
  const limit = JSON.stringify({ message: "ok" }).padEnd(65536)

  assert.strictEqual((yield* post(limit)).status, 200)
  assert.strictEqual((yield* post(limit + " ")).status, 413)
}))

it.effect("enforces the configured read budget without consuming write capacity", () => Effect.gen(function*() {
  const client = yield* http("", undefined, "all", { RATE_LIMIT_READ_RPM: "1" })
  const headers = { host: api, origin }
  assert.strictEqual((yield* client.get("/alpha/example", { headers })).status, 200)
  const excess = yield* client.get("/alpha/example", {
    headers: { ...headers, "cf-connecting-ip": "192.0.2.2", "x-forwarded-for": "192.0.2.2" }
  })
  assert.strictEqual(excess.status, 429)
  assert.isAbove(Number(excess.headers["retry-after"]), 0)
  const body = HttpBody.text(JSON.stringify({ message: "ok" }), "application/json")
  assert.strictEqual((yield* client.post("/alpha/example", { headers, body })).status, 200)
}))

it.effect("answers Unavailable with a one-second retry when the admission store fails", () =>
  Effect.gen(function*() {
    // The test database points at a closed port, so every postgres charge fails.
    const client = yield* http("", undefined, "all", { RATE_LIMIT_PROVIDER: "postgres" })
    const result = yield* client.get("/alpha/example", { headers: { host: api, origin } })

    assert.strictEqual(result.status, 503)
    assert.strictEqual(result.headers["retry-after"], "1")
    assert.strictEqual((yield* result.json as Effect.Effect<{ _tag: string }>)._tag, "Unavailable")
  }))

it.effect("separates trusted visitors and keeps webhook traffic out of sign-in and write budgets", () =>
  Effect.gen(function*() {
    const client = yield* http("", undefined, "all", {
      RATE_LIMIT_CLIENT: "cloudflare",
      RATE_LIMIT_SECURITY_RPM: "1",
      RATE_LIMIT_WEBHOOKS_RPM: "1"
    })
    const login = (ip: string, operation = "begin") => client.post("/identity/" + operation, {
      headers: { host: domain, origin: "https://" + domain, "cf-connecting-ip": ip },
      body: HttpBody.text("{}", "application/json")
    })
    const webhook = client.post("/webhooks/test/unknown", { headers: { host: api, "cf-connecting-ip": "192.0.2.1" } })
    assert.notStrictEqual((yield* webhook).status, 429)
    assert.strictEqual((yield* webhook).status, 429)
    const write = yield* client.post("/system/unknown", { headers: { host: api, "cf-connecting-ip": "192.0.2.1" } })
    assert.notStrictEqual(write.status, 429)
    assert.notStrictEqual((yield* login("192.0.2.1")).status, 429)
    assert.strictEqual((yield* login("192.0.2.1", "password")).status, 429)
    assert.notStrictEqual((yield* login("192.0.2.2")).status, 429)
  }))

it.effect("keys sign-in budgets on the client two trusted proxies forwarded, whatever the client claims", () =>
  Effect.gen(function*() {
    const client = yield* http("", undefined, "all", {
      RATE_LIMIT_CLIENT: "forwarded",
      RATE_LIMIT_TRUSTED_HOPS: "2",
      RATE_LIMIT_SECURITY_RPM: "1"
    })
    // The front proxy appends the client, then the edge appends the front proxy.
    const login = (forwarded: string) =>
      client.post("/identity/begin", {
        headers: { host: domain, origin: "https://" + domain, "x-forwarded-for": forwarded },
        body: HttpBody.text("{}", "application/json")
      })

    assert.notStrictEqual((yield* login("198.51.100.1, 172.18.0.2")).status, 429)
    assert.notStrictEqual((yield* login("198.51.100.2, 172.18.0.2")).status, 429)
    assert.strictEqual((yield* login("198.51.100.2, 198.51.100.1, 172.18.0.2")).status, 429)
    assert.strictEqual((yield* login("203.0.113.9, 198.51.100.1, 172.18.0.2")).status, 429)
  }))

it.effect("refuses a large anonymous worker body before reading it", () =>
  Effect.gen(function*() {
    const client = yield* http()
    const result = yield* client.post("/installed/worker", {
      headers: { host: api },
      body: HttpBody.uint8Array(new Uint8Array(1024 * 1024), "application/octet-stream")
    })

    assert.strictEqual(result.status, 413)
    assert.strictEqual((yield* result.json as Effect.Effect<{ _tag: string }>)._tag, "PayloadTooLarge")
  }))

it.live("answers Unavailable while the body budget is held by another upload", () =>
  Effect.gen(function*() {
    const client = yield* http("", undefined, "all", { HTTP_BODY_BUDGET_BYTES: String(1024 * 1024) })
    const stalled = Stream.concat(Stream.make(new Uint8Array(1024)), Stream.never)

    // Authentication runs before a body is read, so only public endpoints can be stalled without a session.
    // Sixteen stalled 64 KiB bodies hold the whole 1 MiB budget.
    yield* Effect.forEach(
      Array.from({ length: 16 }),
      () =>
        client.post("/alpha/example", {
          headers: { host: api, origin },
          body: HttpBody.stream(stalled, "application/json", 64 * 1024)
        }).pipe(Effect.forkChild),
      { discard: true }
    )

    // The stalled uploads reach the server in their own time, so probe until their reservations hold the budget.
    const second = yield* client.post("/alpha/example", {
      headers: { host: api, origin },
      body: HttpBody.text(JSON.stringify({ message: "ok" }), "application/json")
    }).pipe(
      Effect.repeat({
        until: (response) => response.status === 503,
        schedule: Schedule.spaced("10 millis"),
        times: 200
      })
    )

    assert.strictEqual(second.status, 503)
    assert.strictEqual((yield* second.json as Effect.Effect<{ _tag: string }>)._tag, "Unavailable")
  }))

it.effect("refuses a local upload whose declared size differs from its grant without reading it", () =>
  Effect.gen(function*() {
    const provider = yield* StorageProvider
    const context = yield* Effect.context<StorageProvider>()
    const api = HttpRouter.toWebHandler(localTransfers, { disableLogger: true })
    yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

    const url = yield* provider.signWrite("local", "uploads/one", 8)
    let pulled = false
    const put = (headers: Record<string, string>) =>
      Effect.promise(() =>
        api.handler(
          new Request(url, {
            method: "PUT",
            headers,
            duplex: "half",
            body: new ReadableStream({ pull: () => void (pulled = true) }, { highWaterMark: 0 })
          } as RequestInit),
          context
        )
      )

    assert.strictEqual((yield* put({ "content-length": "9" })).status, 403)
    assert.strictEqual((yield* put({})).status, 403)
    assert.isFalse(pulled)
  }).pipe(
    Effect.provide(
      Layer.unwrap(Effect.gen(function*() {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped()

        return StorageProvider.layer.pipe(
          Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ STORAGE_DIRECTORY: root, DOMAIN: domain })))
        )
      })).pipe(Layer.provide([NodeServices.layer, FetchHttpClient.layer]))
    )
  ))

// Guard for E05-20: not reproduced, because Ingress marks every API response, local downloads included.
it.effect("serves a local storage download with nosniff", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const environment = ConfigProvider.layer(
      ConfigProvider.fromUnknown({ STORAGE_DIRECTORY: root, DOMAIN: domain, FIXTURES: "true" })
    )
    const config = yield* serverConfig.pipe(Effect.provide(environment))
    const storage = StorageProvider.layer.pipe(Layer.provide(environment))
    // Ingress needs a database only for shared rate limits. The default memory counters never connect.
    const database = Database.layer.pipe(
      Layer.provide(ConfigProvider.layer(
        ConfigProvider.fromUnknown({ DATABASE_URL: "postgres://unused@localhost:1/unused" })
      ))
    )
    const live = HttpRouter.serve(Layer.merge(localTransfers, ingress(config, [])), {
      disableListenLog: true,
      disableLogger: true
    }).pipe(
      Layer.provide([database, environment, serverServices.pipe(Layer.provide(environment))]),
      Layer.provideMerge(storage),
      Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" }))
    )
    const context = yield* Layer.build(Layer.merge(live, NodeHttpClient.layerNodeHttp))
    const client = yield* Effect.provide(HttpServer.makeTestClient, context)
    const provider = yield* Effect.provide(StorageProvider, context)
    const relative = (signed: string) => new URL(signed).pathname + new URL(signed).search

    const upload = yield* provider.signWrite("local", "uploads/one", 3)
    const put = yield* client.execute(HttpClientRequest.put(relative(upload), {
      headers: { host: api },
      body: HttpBody.text("one", "application/octet-stream")
    }))

    assert.strictEqual(put.status, 200)

    const download = yield* client.get(relative(yield* provider.signRead("local", "uploads/one", "one.txt")), {
      headers: { host: api }
    })

    assert.strictEqual(download.status, 200)
    assert.strictEqual(download.headers["x-content-type-options"], "nosniff")
    assert.strictEqual(yield* download.text, "one")
  }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, FetchHttpClient.layer])))

it.effect("accepts anonymous share telemetry only on the share host, within the telemetry budget", () =>
  Effect.gen(function*() {
    const client = yield* http("", undefined, "all", { RATE_LIMIT_CLIENT: "cloudflare", RATE_LIMIT_TELEMETRY_RPM: "2" })
    const share = "share." + domain
    const event = { _tag: "error", type: "TypeError", location: { file: "index-a1b2c3d4.js", line: 1, column: 1 } }
    const report = (body: unknown, host = share, ip = "192.0.2.1") =>
      client.post("/telemetry/browser", {
        headers: { host, origin: "https://" + host, "cf-connecting-ip": ip },
        body: HttpBody.text(JSON.stringify(body), "application/json")
      })

    const accepted = yield* report({ revision: platformVersion, events: [event] })
    assert.strictEqual(accepted.status, 200)
    assert.deepStrictEqual(yield* accepted.json, { accepted: 1 })

    const unknown = yield* report({ revision: platformVersion, events: [{ ...event, message: "private" }] })
    assert.strictEqual(unknown.status, 400)
    assert.notInclude(yield* unknown.text, "private")
    assert.strictEqual((yield* report({ revision: platformVersion, events: [event] })).status, 429)

    assert.strictEqual((yield* report({ revision: "stale", events: [event] }, share, "192.0.2.2")).status, 409)
    assert.strictEqual(
      (yield* report(
        { revision: platformVersion, events: Array.from({ length: 17 }, () => event) },
        share,
        "192.0.2.2"
      ))
        .status,
      400
    )
    assert.strictEqual((yield* report({ revision: platformVersion, events: [event] }, api, "192.0.2.3")).status, 403)
    const padding = "x".repeat(16 * 1024)
    assert.strictEqual(
      (yield* report({ revision: platformVersion, events: [event], padding }, share, "192.0.2.3")).status,
      413
    )
  }))
