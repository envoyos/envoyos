/** The status mark of each Console state. */
import { assert, describe, it } from "@effect/vitest"
import { JobStatus } from "@envoyos/protocol/Workflows"

import { statusKind } from "../src/components/Status.tsx"
import { runStatusKinds } from "../src/features/execution/model/statusKinds.ts"

describe("statusKind", () => {
  it.each(
    [
      ["cancelling", "waiting"],
      ["reconciling", "warning"],
      ["Timed out", "failed"],
      ["running", "running"],
      ["Completed", "success"],
      ["Needs your check", "warning"],
      ["Needs reconnecting", "warning"],
      ["Finishing up", "warning"],
      ["Limit reached", "warning"],
      ["Unavailable", "neutral"],
      ["highway", "neutral"]
    ] as const
  )("draws %s as %s", (name, kind) => {
    assert.strictEqual(statusKind(name), kind)
  })

  it("draws every run status in a list the way its typed screen does", () => {
    for (const status of JobStatus.literals) assert.strictEqual(statusKind(status), runStatusKinds[status], status)
  })
})
