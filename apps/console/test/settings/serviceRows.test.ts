/**
 * What the Services page says about each service.
 */
import { assert, it } from "@effect/vitest"
import { setupWith } from "@envoyos/react-host/setup/preview/World"

import type { ServiceCheck } from "../../src/features/settings/atoms/services.ts"
import { readService, type Service, services } from "../../src/features/settings/model/serviceRows.ts"

const read = (step: Service["step"], state: ReturnType<typeof setupWith>["state"], check?: ServiceCheck) => {
  const { action, kind } = readService(services.find((item) => item.step === step)!, state, check)

  return [action, kind]
}

const broken = (name: string): ServiceCheck => ({
  name,
  provider: "r2",
  status: "Unavailable",
  detail: "Read check failed",
  apps: [],
  lastSuccess: null
})

it("asks for what a service still needs", () => {
  const { state } = setupWith({ files: "done", backups: "staged", telegram: "done" })

  assert.deepStrictEqual(read("files", state), ["Manage", "success"])
  assert.deepStrictEqual(read("files", state, broken("Object storage")), ["Manage", "warning"])
  assert.deepStrictEqual(read("backups", state), ["Finish", "warning"])
  assert.deepStrictEqual(read("ai", state), ["Set up", undefined])
  assert.deepStrictEqual(read("telegram", state), ["Link chat", "warning"])
  assert.deepStrictEqual(read("telegram", { ...state, telegram: { ...state.telegram, linked: true } }), [
    "Manage",
    "success"
  ])
})

it("shows why the last save refused a service", () => {
  const { state } = setupWith({ backups: "staged" })
  const steps = state.steps.map((item) => item.step === "backups" ? { ...item, failure: "Refused." } : item)

  assert.strictEqual(readService(services[1]!, { ...state, steps }, undefined).text, "Refused.")
})
