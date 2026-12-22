/** Run statuses fall in exactly one group, and which of them can be retried. */
import { assert, describe, it } from "@effect/vitest"
import { JobStatus } from "@envoyos/protocol/Workflows"

import {
  activeStatuses,
  finishedStatuses,
  retryable,
  waitingStatuses
} from "../../src/features/execution/model/runStatus.ts"

const groups: ReadonlyArray<ReadonlyArray<string>> = [waitingStatuses, activeStatuses, finishedStatuses]

it("each protocol run status sits in exactly one group", () => {
  const misplaced = JobStatus.literals.filter((status) => groups.filter((group) => group.includes(status)).length !== 1)

  assert.deepStrictEqual(misplaced, [])
})

describe("retryable", () => {
  const cases = [
    ["failed", true],
    ["cancelled", true],
    ["timed_out", true],
    ["completed", false],
    ["waiting_approval", false],
    ["running", false]
  ] as const

  it.each(cases)("%s is retryable: %s", (status, expected) => {
    assert.strictEqual(retryable(status), expected)
  })
})
