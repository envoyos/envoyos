import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { HttpBody, HttpClientRequest } from "effect/http"

import { alpha, beta, domain } from "../fixtures/Applications.ts"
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

  for (const path of ["/system/home/widget", "/system/ai/widget", "/system/live?resource=widget"]) {
    assert.strictEqual((yield* preflight(path, origin)).status, 204)
    assert.strictEqual((yield* preflight(path, "https://os.localhost:8443")).status, 403)
  }
  for (const path of ["/system/live", "/system/live?resource=widget&resource=job", "/system/ai/filters"]) {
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

  assert.strictEqual(unsigned.status, 401)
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
