/**
 * How the server's steps become the screens of the setup.
 */
import { assert, describe, it } from "@effect/vitest"

import { setupWith } from "../../src/setup/preview/World.ts"
import { pageStatus, setupPages } from "../../src/setup/SetupModel.ts"

const files = setupPages[0]!

const statusOf = (steps: Parameters<typeof setupWith>[0]) => pageStatus(files, setupWith(steps).state)

describe("pageStatus", () => {
  it("asks for a screen until each of its steps is decided", () => {
    assert.strictEqual(statusOf({ files: "done" }), "open")
    assert.strictEqual(statusOf({ files: "done", backups: "skipped" }), "done")
    assert.strictEqual(statusOf({ files: "skipped", backups: "skipped" }), "later")
    assert.strictEqual(statusOf({ files: "done", backups: "staged" }), "staged")
  })

  it("puts a value the last save refused before everything else", () => {
    const { state } = setupWith({ files: "done", backups: "staged" })
    const steps = state.steps.map((item) => item.step === "backups" ? { ...item, failure: "Refused." } : item)

    assert.strictEqual(pageStatus(files, { ...state, steps }), "failed")
  })
})
