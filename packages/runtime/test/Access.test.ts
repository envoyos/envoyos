import { assert, it } from "@effect/vitest"
import { Application, discover } from "@envoyos/sdk/Application"
import { session } from "@envoyos/sdk/Client"
import { make } from "@envoyos/sdk/Jobs"
import { Snapshot, WidgetInput } from "@envoyos/sdk/Widgets"
import { grantUntil } from "@envoyos/testing/Access"
import { expectFailure } from "@envoyos/testing/Failures"
import { fixtures, provider } from "@envoyos/testing/Fixtures"
import { Clock, Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { runAuthorized } from "../src/Session.ts"

import { authorize } from "../src/Access.ts"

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
    name: "Journal",
    version: "1.0.0",
    description: "Personal notebook",
    capabilities: { required: ["entries.write"], optional: ["ai.generate"] }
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

it("rejects infrastructure and grants outside the selected profile", () => {
  const utility = {
    id: "utility",
    name: "Utility",
    version: "1.0.0",
    description: "Utility",
    profile: "static",
    surfaces: ["web"],
    capabilities: { required: [], optional: [] }
  } as const
  const database = { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
  const data = { ...utility, profile: "data", database, surfaces: ["api"] } as const

  Application.make(utility)
  Application.make(data)
  const panel = { name: "Search time", metric: "p95", operation: "search", display: "chart" } as const
  Application.make({ ...data, dashboard: [panel] })
  assert.throws(() => Application.make({ ...data, dashboard: [panel, panel] }))
  assert.throws(() => Application.make({ ...data, dashboard: [{ ...panel, app: "other" }] }))
  assert.throws(() => Application.make({ ...utility, database }))
  assert.throws(() => Application.make({ ...utility, capabilities: { required: [], optional: ["jobs.run"] } }))
  assert.throws(() => Application.make({ ...utility, callback: "https://other.test/callback" }))
  assert.throws(() => Application.make({ ...data, surfaces: ["api", "worker"] }))
  assert.throws(() => Application.make({ ...data, profile: "background", surfaces: ["api", "worker"] }))
})

it("keeps desktop entries bound to a web app and rejects ambiguous shortcuts", () => {
  const base = {
    id: "journal",
    name: "Journal",
    description: "Notebook",
    version: "1.0.0",
    capabilities: { required: [], optional: [] }
  }
  const app = { ...base, surfaces: ["web"] } as const
  const shortcut = { id: "entries", name: "Entries", path: "/entries?sort=new#recent" }

  assert.throws(() => Application.make({ ...base, desktop: { shortcuts: [shortcut] } }))
  assert.throws(() => Application.make({ ...app, desktop: { shortcuts: [shortcut, shortcut] } }))

  const widget = { ...shortcut, kind: "shortcuts", links: [shortcut, shortcut] } as const

  assert.throws(() => Application.make({ ...app, desktop: { widgets: [widget] } }))

  const live = { ...shortcut, kind: "live", layout: [{ id: "count", kind: "text", text: "Entries" }] } as const
  const job = make({
    name: "journal.count",
    version: 1,
    timeout: 10000,
    attempts: 1,
    concurrency: 1,
    input: WidgetInput,
    output: Snapshot
  })
  const connected = { ...live, provider: job.name }

  Application.make({ ...app, desktop: { widgets: [live] } })
  Application.make({
    ...app,
    surfaces: ["web", "api", "worker"],
    capabilities: { required: ["jobs.run"], optional: [] },
    jobs: [job],
    desktop: { widgets: [connected] }
  })
  assert.throws(() => Application.make({ ...app, desktop: { widgets: [connected] } }))
  assert.throws(() =>
    Application.make({
      ...app,
      desktop: { widgets: [{ ...live, layout: [{ id: "a", kind: "checkbox", action: "edit" }] }] }
    })
  )
  assert.throws(() =>
    Application.make({ ...app, desktop: { widgets: [{ ...live, layout: [{ id: "a", kind: "row", parent: "a" }] }] } })
  )

  for (const path of [
    "//external.test",
    "/\\external.test",
    "/\t/external.test",
    "https://external.test",
    "javascript:alert(1)"
  ]) {
    const link = { ...shortcut, path }
    assert.throws(() =>
      Application.make({ ...app, desktop: { widgets: [{ ...live, layout: [{ id: "a", kind: "button", path }] }] } })
    )

    assert.throws(() => Application.make({ ...app, desktop: { commands: [link] } }))
    assert.throws(() => Application.make({ ...app, desktop: { widgets: [{ ...widget, links: [link] }] } }))
  }

  for (const points of [[1], [0, Infinity], Array.from({ length: 65 }, (_, index) => index)]) {
    const trend = { ...shortcut, kind: "trend", value: "10", points } as const

    assert.throws(() => Application.make({ ...app, desktop: { widgets: [trend] } }))
  }
})

it("rejects ambiguous permissions and unknown configuration in an app declaration", () => {
  const base = { id: "journal", name: "Journal", description: "Notebook", version: "1.0.0" }
  assert.throws(() =>
    Application.make({ ...base, capabilities: { required: ["ai.generate"], optional: ["ai.generate"] } })
  )
  assert.throws(() => Application.make({ ...base, capabilities: { required: [], optional: [] }, secret: "private" }))
})

it.effect("concurrent provider attempts respect the cap through an outage", () => Effect.gen(function*() {
  const model = yield* provider(2)
  yield* model.outage(true)
  assert.strictEqual((yield* Effect.flip(model.call(Effect.void)))._tag, "Unavailable")
  yield* model.outage(false)
  let calls = 0
  const attempt = model.call(Effect.sync(() => ++calls)).pipe(
    Effect.match({ onSuccess: () => "ok", onFailure: (error) => error._tag })
  )
  const outcomes = yield* Effect.all([attempt, attempt], { concurrency: "unbounded" })
  assert.deepStrictEqual(outcomes.sort(), ["QuotaExceeded", "ok"])
  assert.strictEqual(calls, 1)
  assert.strictEqual(yield* model.remaining, 0)
}))

it.effect("reads only the app session under its trusted API prefix with credentials", () => Effect.gen(function*() {
  const identity = { actor: { id: "alice", kind: "guest", fresh: true }, csrf: "proof" }
  const result = yield* session("https://api.example.org/journal").pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(FetchHttpClient.Fetch, (url, init) => {
      const request = new Request(url, init)
      assert.strictEqual(request.url, "https://api.example.org/journal/session")
      assert.strictEqual(request.credentials, "include")
      return Promise.resolve(Response.json(identity))
    })
  )
  assert.deepStrictEqual(result, identity)
}))
