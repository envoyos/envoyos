import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect } from "effect"

import { origin } from "./fixture.ts"
import { loadSettings } from "./Settings.ts"
import { record, summary } from "./trace.ts"

it("retains only known paths, numeric timing fields and benchmark IDs", () => {
  const response = {
    url: () => origin("tide") + "/user/secret?token=secret#secret",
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

it("reports p95 only from 100 launches and keeps timeouts as unbounded ranks", () => {
  const short = summary(Array.from({ length: 30 }, (_, i) => ({ ok: i < 28, action: i + 1 })), 1)
  const full = summary(Array.from({ length: 100 }, (_, i) => ({ ok: true, action: i + 1 })), 1)

  assert.strictEqual(short.count, 30)
  assert.strictEqual(short.failed, 2)
  assert.strictEqual(short.p90, 27)
  assert.strictEqual(short.p95, null)
  assert.deepStrictEqual([full.p50, full.p90, full.p95], [50, 90, 95])
})

it("reproduces bootstrap intervals from the recorded seed", () => {
  const launches = Array.from({ length: 100 }, (_, i) => ({ ok: true, action: (i * 37) % 101 }))

  assert.deepStrictEqual(summary(launches, 7).ci, summary(launches, 7).ci)
  assert.notDeepEqual(summary(launches, 7).ci, summary(launches, 8).ci)
})

it.effect("refuses a perf project name that could reach a shell", () =>
  Effect.gen(function*() {
    const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({ PERF_PROJECT: "eosperf1;rm" }))

    yield* loadSettings.pipe(Effect.provide(settings), expectFailure({ _tag: "ConfigError" }))
  }))
