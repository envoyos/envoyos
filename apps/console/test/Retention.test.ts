/** The retention change the form sends. */
import { assert, describe, it } from "@effect/vitest"
import { defaultRetention } from "@envoyos/protocol/Retention"

import { changeOf, draftOf } from "../src/features/data/model/retention.ts"

describe("retention change", () => {
  it("sends the whole policy with the revision the form was read at", () => {
    const draft = draftOf(defaultRetention)

    const change = changeOf({ ...draft, days: { ...draft.days, activity: "14", files: "30" }, forever: true }, 3)

    assert.deepStrictEqual(change, {
      revision: 3,
      policy: { ...defaultRetention, activity: 14, files: 30, audit: null }
    })
  })

  it("sends nothing while a field is outside its limits", () => {
    const draft = draftOf(defaultRetention)

    assert.isUndefined(changeOf({ ...draft, days: { ...draft.days, activity: "3" } }, 3))
    assert.isUndefined(changeOf({ ...draft, days: { ...draft.days, audit: "364" } }, 3))
    assert.isUndefined(changeOf({ ...draft, days: { ...draft.days, files: "0" } }, 3))
    assert.isUndefined(changeOf({ ...draft, days: { ...draft.days, files: "91" } }, 3))
  })
})
