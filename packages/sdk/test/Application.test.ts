/**
 * Which applications may sleep.
 */
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

import { Application, sleeps } from "../src/Application.ts"
import { make } from "../src/Jobs.ts"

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
})
