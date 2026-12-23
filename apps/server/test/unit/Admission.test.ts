/**
 * Tests the request budgets that admission assigns to OAuth, MCP, write and browser report routes.
 */
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Option } from "effect"
import { HttpServerRequest } from "effect/http"

import { RateLimitSettings } from "../../src/config/RateLimitSettings.ts"
import { admission, clientKey } from "../../src/platform/ratelimit/Admission.ts"

it("gives OAuth endpoints a smaller budget than MCP calls", () => {
  const admit = admission()

  for (let request = 0; request < 30; request++) {
    assert.strictEqual(admit("GET", "/oauth/authorize", 0, "client"), 0)
  }

  assert.isAbove(admit("POST", "/oauth/token", 0, "client"), 0)
  assert.strictEqual(admit("POST", "/mcp", 0, "client"), 0)
})

it("keeps browser reports out of the write budget", () => {
  const admit = admission()

  for (let request = 0; request < 240; request++) {
    assert.strictEqual(admit("POST", "/system/telemetry/browser", 0, "client"), 0)
  }

  assert.isAbove(admit("POST", "/system/telemetry/browser", 0, "client"), 0)
  assert.strictEqual(admit("POST", "/system/search", 0, "client"), 0)
})

it("keeps the owner's pairing review out of the aggregate that anonymous sign-ins fill", () => {
  const admit = admission()

  for (let request = 0; request < 300; request++) {
    admit("POST", "/identity/begin", 0, "anonymous-" + request)
  }

  assert.isAbove(admit("POST", "/identity/password", 0, "late"), 0)
  assert.strictEqual(admit("POST", "/identity/approve", 0, "owner"), 0)
})

it.effect("counts every address of one IPv6 /64 as one client", () =>
  Effect.gen(function*() {
    const identify = yield* clientKey.pipe(Effect.provide(RateLimitSettings.layer))
    const key = (address: string) =>
      identify(
        HttpServerRequest.fromWeb(new Request("http://api/")).modify({
          peerAddress: Option.some(address)
        })
      )

    assert.strictEqual(key("2001:db8:1:2::1"), key("2001:db8:1:2:ffff:1:2:3"))
    assert.notStrictEqual(key("2001:db8:1:2::1"), key("2001:db8:1:3::1"))
    assert.strictEqual(key("::ffff:192.0.2.7"), key("192.0.2.7"))
    assert.notStrictEqual(key("192.0.2.7"), key("192.0.2.8"))
  }))

it.effect("trusts cf-connecting-ip only from a private or Cloudflare peer", () =>
  Effect.gen(function*() {
    const identify = yield* clientKey.pipe(
      Effect.provide(
        RateLimitSettings.layer.pipe(
          Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ RATE_LIMIT_CLIENT: "cloudflare" })))
        )
      )
    )
    const key = (peer: string, header: string) =>
      identify(
        HttpServerRequest.fromWeb(new Request("http://api/", { headers: { "cf-connecting-ip": header } })).modify({
          peerAddress: Option.some(peer)
        })
      )

    assert.strictEqual(key("10.0.0.2", "198.51.100.1"), key("172.18.0.9", "198.51.100.1"))
    assert.strictEqual(key("162.158.1.1", "198.51.100.1"), key("10.0.0.2", "198.51.100.1"))
    assert.strictEqual(key("::ffff:10.0.0.2", "198.51.100.1"), key("10.0.0.2", "198.51.100.1"))
    assert.strictEqual(key("203.0.113.5", "198.51.100.1"), key("203.0.113.5", "198.51.100.2"))
    assert.notStrictEqual(key("203.0.113.5", "198.51.100.1"), key("10.0.0.2", "198.51.100.1"))
  }))

it("counts only the aggregate when another store keeps the client counters", () => {
  const limits = {
    worker: 1,
    security: 1,
    bootstrap: 1,
    read: 2,
    write: 1,
    docs: 1,
    webhooks: 1,
    mcp: 1,
    oauth: 1,
    installed: 1,
    telemetry: 1
  }
  const admit = admission(limits, { clients: false })

  for (let request = 0; request < 20; request++) {
    assert.strictEqual(admit("GET", "/system/status", 0, "client"), 0)
  }

  assert.strictEqual(admit("GET", "/system/status", 0, "other"), 60)
})
