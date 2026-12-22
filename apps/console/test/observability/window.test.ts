/** The labels of observability time windows. */
import { assert, it } from "@effect/vitest"

import { windowLabel } from "../../src/features/observability/model/window.ts"

it.each(
  [
    ["1h", "the last hour"],
    ["15m", "the last 15 minutes"],
    ["24h", "the last 24 hours"]
  ] as const
)("names the %s window %j", (since, expected) => {
  assert.strictEqual(windowLabel(since), expected)
})
