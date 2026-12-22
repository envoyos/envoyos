import { assert, describe, it } from "@effect/vitest"

import { statusKind } from "../src/components/Status.tsx"

describe("statusKind", () => {
  it.each(
    [
      ["cancelling", "waiting"],
      ["Timed out", "failed"],
      ["running", "running"],
      ["Completed", "success"],
      ["Needs your check", "warning"],
      ["highway", "neutral"]
    ] as const
  )("draws %s as %s", (name, kind) => {
    assert.strictEqual(statusKind(name), kind)
  })
})
