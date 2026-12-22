/**
 * Tests the request budgets that admission assigns to OAuth, MCP, write and browser report routes.
 */
import { assert, it } from "@effect/vitest"

import { admission } from "../../src/platform/ratelimit/Admission.ts"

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
