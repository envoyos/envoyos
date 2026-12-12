import { assert, describe, it } from "@effect/vitest"
import { classOf } from "../../../../src/platform/ratelimit/RateLimits.ts"

describe("classOf", () => {
  it.each(
    [
      ["health", "GET", "/health/ready", undefined],
      ["another app", "POST", "/drive/devices/pair", undefined],
      ["reading the session", "GET", "/tide/auth/session", "read"],
      ["issuing a pairing code", "POST", "/tide/devices/pairings", "write"],
      ["a pairing attempt", "POST", "/tide/devices/pair", "pair"],
      ["a capture upload", "POST", "/tide/ingest", "ingest"],
      ["a read", "GET", "/tide/version", "read"],
      ["a HEAD", "HEAD", "/tide/version", "read"],
      ["a write", "PATCH", "/tide/accounts/account_01m9d3xr80f8dr5gymwqvafe69", "write"]
    ] as const
  )("%s", (_, method, path, expected) => {
    assert.strictEqual(classOf(method, path), expected)
  })
})
