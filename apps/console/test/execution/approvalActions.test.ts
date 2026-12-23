/** An expired request offers no decision, since Core refuses one past the deadline. */
import { assert, it } from "@effect/vitest"

import { approvalActions, expired } from "../../src/features/execution/model/approvalActions.ts"

const approval = { id: "a", app: "tide", job: "sync", status: "Pending", expires: 1_000, digest: "d" }

it("treats a pending request past its deadline as expired", () => {
  assert.isFalse(expired(approval, 999))
  assert.isTrue(expired(approval, 1_000))
  assert.isFalse(expired({ ...approval, status: "Approved" }, 2_000))
  assert.isFalse(approvalActions.approve.available({ ...approval, status: "Approved" }))
})
