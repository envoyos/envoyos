import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import { AppUpdatesForm } from "../../src/features/platform/model/appUpdateOverrideForm.ts"

it("keeps an override without a mode on the default mode", () => {
  const policy = Schema.decodeSync(AppUpdatesForm)({
    mode: "stable",
    zone: "UTC",
    hour: "3",
    frequency: "6",
    overrides: {
      tide: { mode: "", repository: "envoyos/tide" },
      notes: { mode: "beta", repository: "" },
      drive: { mode: "", repository: "" }
    }
  })

  assert.deepStrictEqual(policy.overrides, [
    { slug: "tide", repository: "envoyos/tide" },
    { slug: "notes", repository: "", mode: "beta" }
  ])
})
