/**
 * Tests host capacity checks, resource limits, incident grouping and redacted app diagnostics.
 */
import { assert, it } from "@effect/vitest"
import { AppSample, diagnosis, presets, ResourceRequest } from "@envoyos/protocol/DiagnosticsHost"
import { Schema } from "effect"

import { composeFile, Deployment, poolProblem } from "../src/AppCompose.ts"
import { redactLogs } from "../src/AppLogs.ts"
import { connectionPressure, deploymentSpace, shortage, updateIncidents } from "../src/DiagnosticsHost.ts"

const capacity = { cores: 2, memoryMiB: 2048, availableMiB: 768, freeDiskMiB: 1024, diskMiB: 4096, load: 0 }
const id = Deployment.fields.id.make("dbbe8ce8-9461-42cd-8001-829de5f6c01e")

it("reserves memory and disk headroom, counting only additional RAM on resize", () => {
  assert.equal(deploymentSpace(0), 1024)
  assert.equal(deploymentSpace(1024 ** 3), 3136)
  assert.isUndefined(shortage(capacity, presets.Standard, 0))
  assert.isString(shortage(capacity, presets.Large, 0))
  assert.isUndefined(shortage(capacity, presets.Large, 512))
  assert.isString(shortage({ ...capacity, cores: 1 }, presets.Large, 512))
  assert.isString(shortage({ ...capacity, freeDiskMiB: 1023 }, presets.Small, 0))
})

it("enforces approved limits and leaves managed restarts to the host", () => {
  const request = {
    action: "resources",
    id,
    slug: "example",
    revision: 2,
    expected: presets.Standard,
    ...presets.Small
  }
  assert.isTrue(Schema.is(ResourceRequest)(request))
  for (const patch of [{ cpu: 0 }, { cpu: 0.37 }, { connections: 65 }, { memoryMiB: 127 }, { expected: undefined }]) {
    assert.isFalse(Schema.is(ResourceRequest)({ ...request, ...patch }))
  }
  const { services: { app } } = composeFile(
    {
      id,
      project: "example",
      managed: true,
      manual: false,
      slug: "example",
      version: "1.0.0",
      origin: "https://app.example.org",
      issuer: "https://api.example.org",
      image: "ghcr.io/example/example@sha256:" + "a".repeat(64),
      port: 4201
    },
    presets.Small,
    { maxSizeMegabytes: 25, maxFiles: 5 }
  )
  assert.equal(app.healthcheck.test[0], "CMD-SHELL")
  assert.equal(app.healthcheck.start_interval, "2s")
  assert.equal(app.healthcheck.interval, "30s")
  assert.equal(app.restart, "no")
  assert.deepEqual(app.logging, { options: { "max-size": "25m", "max-file": "5" } })
  assert.equal(app.cpus, 0.5)
  assert.equal(app.mem_limit, "256m")
  assert.equal(app.environment.DATABASE_POOL_MAX, "2")
  assert.equal(app.environment.NODE_OPTIONS, "--max-semi-space-size=1 --max-old-space-size=192")
})

it("groups repeated failures, queues one recovery and reopens a later incident separately", () => {
  const issue = new Map([["app.example", "Application unavailable"]])
  const [opened] = updateIncidents([], issue, 1)
  assert.isFalse(opened.notified)
  const ongoing = updateIncidents([{ ...opened, notified: true }], issue, 2)
  assert.deepEqual(ongoing, [{ ...opened, notified: true, count: 2, latest: 2 }])
  const closed = updateIncidents(ongoing, new Map(), 3)
  assert.deepEqual(closed, [{ ...ongoing[0], resolved: 3, notified: false }])
  const next = updateIncidents(closed, issue, 4)
  assert.equal(next.length, 2)
  assert.equal(next[0].started, 4)
  assert.equal(next[1].resolved, 3)
})

it("rejects unsafe plans and contradictory signed reservations", () => {
  const profile = { minimum: 5, recommended: 8, listeners: 1, workflows: 1, requiresIssuer: true }
  assert.isTrue(Schema.is(Deployment.fields.database)(profile))
  for (const change of [{ minimum: 2 }, { recommended: 4 }, { recommended: 65 }, { listeners: -1 }, { workflows: 4 }]) {
    assert.isFalse(Schema.is(Deployment.fields.database)({ ...profile, ...change }))
  }
  assert.strictEqual(poolProblem(undefined, 12)?._tag, "ReleaseRejected")
  for (const limit of [1, 2, 3, 4]) assert.strictEqual(poolProblem(profile, limit)?._tag, "CapacityExceeded")
  for (const limit of [5, 8, 12]) assert.isUndefined(poolProblem(profile, limit))
})

it("strips private fields and distinguishes stale, saturated and optional failures", () => {
  const sample = Schema.decodeUnknownSync(AppSample)({
    sampledAt: 10,
    lastSuccess: 10,
    database: "ready",
    used: 2,
    poolPending: 1,
    poolCheckoutMs: 8,
    max: 5,
    issuer: "available",
    transport: "private",
    issuerMs: 9,
    worker: "stopped",
    ai: "disabled",
    storage: "unavailable",
    ready: true,
    sql: "private"
  })
  assert.isFalse(Object.hasOwn(sample, "sql"))
  assert.equal(sample.issuerMs, 9)
  assert.equal(sample.poolPending, 1)
  assert.equal(sample.poolCheckoutMs, 8)
  assert.isUndefined(diagnosis(sample, 12))
  assert.match(diagnosis({ ...sample, ready: false, issuer: "unavailable" }, 12)!, /can’t reach EnvoyOS sign-in/)
  assert.match(diagnosis(sample, 26000)!, /stopped reporting/)
  assert.match(diagnosis({ ...sample, database: "saturated", ready: false }, 12)!, /Raise its limit/)
})

it("only reports connection pressure for exhausted sessions or overcommitted limits", () => {
  const budget = { maximum: 100, reserved: 3, available: 0, sessions: 6 }
  assert.isUndefined(connectionPressure(budget))
  assert.match(connectionPressure({ ...budget, sessions: 97 })!, /ordinary connections/)
  assert.match(connectionPressure({ ...budget, available: -2 })!, /lower app limits/i)
})

it("publishes only Docker timestamps and fixed labels for private application output", () => {
  const logs = redactLogs([
    "2026-01-01T00:00:00.000000000Z [00:00:00.000] ERROR (#1): Worker stopped token=private",
    "2026-01-01T00:00:01.123456789Z WARN database password=private",
    "2026-01-01T00:00:02.000000000Z user@example.org",
    "invalid timestamp ERROR secret"
  ].join("\n"))

  assert.deepStrictEqual(logs, [
    { at: 1767225602000, level: "Other", topic: "Application" },
    { at: 1767225601123, level: "Warning", topic: "Database" },
    { at: 1767225600000, level: "Error", topic: "Worker" }
  ])
})
