/**
 * Which applications may sleep.
 */
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

import { Application, sleeps } from "../src/Application.ts"
import { make } from "../src/Jobs.ts"
import { Snapshot, WidgetInput } from "../src/Widgets.ts"

const job = make({
  name: "digest.send",
  version: 1,
  timeout: 10000,
  attempts: 1,
  concurrency: 1,
  input: Schema.Struct({ day: Schema.String }),
  output: Schema.Struct({ sent: Schema.Boolean })
})

const worker = Application.make({
  id: "digest",
  name: "Digest",
  description: "Sends a daily digest",
  version: "1.0.0",
  profile: "background",
  surfaces: ["api", "worker"],
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 1, requiresIssuer: true },
  jobs: [job],
  capabilities: { required: ["jobs.run"], optional: [] }
})

describe("sleeps", () => {
  it("lets a background app with only a worker and an API sleep", () => {
    assert.isTrue(sleeps(worker))
  })

  it("keeps an app with a web surface running", () => {
    assert.isFalse(sleeps(Application.make({ ...worker, surfaces: ["web", "api", "worker"] })))
  })

  it("keeps an app that shares documents running", () => {
    assert.isFalse(
      sleeps(Application.make({ ...worker, capabilities: { required: ["jobs.run"], optional: ["sharing.documents"] } }))
    )
  })

  it("keeps an app that resolves references running", () => {
    assert.isFalse(sleeps(Application.make({ ...worker, resources: [{ name: "note", label: "Note", resolve: 1 }] })))
  })
})

describe("Application.make", () => {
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
      profile: "static",
      capabilities: { required: [], optional: [] }
    } as const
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
    const connected = { ...live, provider: "count" }

    Application.make({ ...app, desktop: { widgets: [live] } })
    Application.make({
      ...app,
      profile: "background",
      surfaces: ["web", "api", "worker"],
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 1, requiresIssuer: true },
      capabilities: { required: ["jobs.run"], optional: [] },
      jobs: [job],
      provides: [{
        name: "count",
        version: 1,
        job: job.name,
        title: "Count entries",
        description: "Count today's entries",
        risk: "read",
        audiences: ["home"]
      }],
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
    const base = {
      id: "journal",
      profile: "static",
      name: "Journal",
      description: "Notebook",
      version: "1.0.0"
    } as const
    assert.throws(() =>
      Application.make({ ...base, capabilities: { required: ["ai.generate"], optional: ["ai.generate"] } })
    )
    assert.throws(() => Application.make({ ...base, capabilities: { required: [], optional: [] }, secret: "private" }))
  })
})
