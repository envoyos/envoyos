import { assert, describe, it } from "@effect/vitest"
import { AccountId } from "@envoyos/tide-domain/Ids"
import { groupByScope } from "../../../../../src/features/memory/model/groups.ts"
import { memoryOf } from "../../../../fixtures/Memory.ts"

const ACCOUNT = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1")

describe("groupByScope", () => {
  it("groups entries by scope, You first", () => {
    const person = memoryOf(1, { scope: "person" })
    const you = memoryOf(2)
    const post = memoryOf(3, { scope: "post" })
    assert.deepStrictEqual(groupByScope([person, you, post], []), [
      { key: "you", label: "You", entries: [you] },
      { key: "person", label: "People", entries: [person] },
      { key: "post", label: "Posts", entries: [post] }
    ])
  })

  it("puts account entries under their account's handle", () => {
    const entry = memoryOf(1, { scope: "account", accountId: ACCOUNT })
    assert.deepStrictEqual(groupByScope([entry], [{ id: ACCOUNT, handle: "envoy1084" }]), [
      { key: ACCOUNT, label: "@envoy1084", entries: [entry] }
    ])
  })
})
