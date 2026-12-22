/**
 * Tests the descriptions of the runtime actions on a managed app.
 */
import { assert, it } from "@effect/vitest"

import { hostActionDescriptions } from "../../src/features/platform/model/hostActions.ts"

it("describes every confirmed app action in words, never the app address", () => {
  for (const app of [{}, { static: true as const }]) {
    for (const describe of Object.values(hostActionDescriptions)) {
      const text = describe(app)

      assert.isAbove(text.length, 0)
      assert.notInclude(text, "https://")
    }
  }
})
