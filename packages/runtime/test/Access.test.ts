import { assert, it } from "@effect/vitest"
import { Application, discover } from "@envoyos/sdk/Application"
import { grantUntil } from "@envoyos/testing/Access"
import { expectFailure } from "@envoyos/testing/Failures"
import { fixtures } from "@envoyos/testing/Fixtures"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"

import { authorize } from "../src/Access.ts"
import { runAuthorized } from "../src/Session.ts"

it.effect("requires an unexpired grant for the exact authenticated operation", () => Effect.gen(function*() {
  const operation = {
    installation: "demo",
    app: "journal",
    actor: "guest",
    capability: "files.read",
    resource: "folder/1"
  }
  const grant = grantUntil(operation, (yield* Clock.currentTimeMillis) + 1000)

  yield* authorize(operation, [grant])
  for (const key of Object.keys(operation)) {
    assert.strictEqual((yield* Effect.flip(authorize({ ...operation, [key]: "other" }, [grant])))._tag, "AccessDenied")
  }
  yield* authorize(operation, []).pipe(expectFailure({ _tag: "AccessDenied" }))

  const unbounded = { ...grant, expiresAt: Infinity }
  const anonymous = { ...operation, actor: "" }

  assert.strictEqual((yield* Effect.flip(authorize(operation, [unbounded])))._tag, "AccessDenied")
  assert.strictEqual(
    (yield* Effect.flip(authorize(anonymous, [{ ...grant, actor: "" }])))._tag,
    "AccessDenied"
  )
  yield* authorize(operation, [unbounded, grant])

  yield* TestClock.adjust(1000)
  yield* authorize(operation, [grant]).pipe(expectFailure({ _tag: "AccessDenied" }))
}))

it.effect("revocation stops a previously constructed operation and capability discovery", () => Effect.gen(function*() {
  const app = Application.make({
    id: "journal",
    profile: "data",
    name: "Journal",
    version: "1.0.0",
    description: "Personal notebook",
    surfaces: ["api"],
    capabilities: { required: ["entries.write"], optional: ["ai.generate"] },
    database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
  })
  const principal = { installation: "demo", actor: "owner", app: app.id }
  const grant = grantUntil(
    { ...principal, capability: "entries.write", resource: "entry/1" },
    (yield* Clock.currentTimeMillis) + 1000
  )
  const fixture = yield* fixtures(principal, [grant])
  let writes = 0
  const write = runAuthorized(app, "entries.write", "entry/1", Effect.sync(() => ++writes))
  const status = discover(app, "ai.generate")

  yield* Effect.gen(function*() {
    assert.strictEqual((yield* status)._tag, "NotConfigured")
    yield* fixture.set("ai.generate", { _tag: "QuotaExceeded" })
    assert.strictEqual((yield* status)._tag, "QuotaExceeded")
    assert.strictEqual(yield* write, 1)

    yield* fixture.replaceGrants([])
    assert.strictEqual((yield* Effect.flip(write))._tag, "AccessDenied")
    yield* fixture.replaceGrants([grant])
    yield* fixture.advance(1000)
    assert.strictEqual((yield* Effect.flip(write))._tag, "AccessDenied")
    yield* fixture.replaceGrants([{ ...grant, expiresAt: 2000 }])
    assert.strictEqual(yield* write, 2)

    yield* fixture.revoke

    assert.strictEqual((yield* Effect.flip(write))._tag, "AccessDenied")
    assert.strictEqual((yield* status)._tag, "Denied")
    assert.strictEqual(writes, 2)
  }).pipe(Effect.provide(fixture.layer))
}))
