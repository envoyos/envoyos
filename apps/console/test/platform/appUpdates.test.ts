/**
 * Tests the per-app update override form.
 */
import { assert, it } from "@effect/vitest"
import { Option, Schema } from "effect"

import { AppUpdatesForm } from "../../src/features/platform/model/appUpdateOverrideForm.ts"

it("keeps an override without a mode on the default mode", () => {
  const policy = Schema.decodeSync(AppUpdatesForm)({
    mode: "stable",
    zone: "UTC",
    hour: "3",
    frequency: "6",
    overrides: [
      { slug: "tide", mode: "", repository: "envoyos/tide" },
      { slug: "notes", mode: "beta", repository: "" },
      { slug: "drive", mode: "", repository: "" }
    ]
  })

  assert.deepStrictEqual(policy.overrides, [
    { slug: "tide", repository: "envoyos/tide" },
    { slug: "notes", repository: "", mode: "beta" }
  ])
})

it("refuses a maintenance window in a zone the browser cannot format in", () => {
  const values = { mode: "stable", hour: "3", frequency: "6", overrides: [] }
  const decode = Schema.decodeUnknownOption(AppUpdatesForm)

  assert.isTrue(Option.isSome(decode({ ...values, zone: "Asia/Kolkata" })))
  assert.isTrue(Option.isNone(decode({ ...values, zone: "Asia/Kolkatta" })))
  assert.isTrue(Option.isNone(decode({ ...values, zone: "UTC+5" })))
})
