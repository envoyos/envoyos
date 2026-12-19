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
