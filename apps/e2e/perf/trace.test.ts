import { assert, it } from "@effect/vitest"

import { record, summary } from "./trace.ts"

it("retains only known paths, numeric timing fields and benchmark IDs", () => {
  const response = {
    url: () => "https://tide.example.test/user/secret?token=secret#secret",
    status: () => 200,
    headers: () => ({ "server-timing": "grant;dur=4, secret;dur=2", "x-bench": "secret", "set-cookie": "secret" }),
    request: () => ({ resourceType: () => "fetch", timing: () => ({ startTime: 120, responseStart: 6 }) })
  }

  const sample = record(response, 100)

  assert.deepEqual(sample, { kind: "fetch", status: 200, route: "other", at: 20, ttfb: 6, grant: 4 })
  assert.strictEqual(
    record({ ...response, url: () => "https://api.example.test/system/session?token=secret#secret" }, 100).route,
    "/system/session"
  )
})

it("keeps timeouts in the nearest-rank percentile and reports an unbounded tail as null", () => {
  const launches = Array.from({ length: 30 }, (_, i) => ({ ok: i < 28, action: i + 1 }))

  assert.deepEqual(summary(launches), { count: 30, failed: 2, p50: 15, p95: null })
})
