import { assert, describe, it } from "@effect/vitest"
import { defaultRetention } from "@envoyos/protocol/Retention"
import { Effect, Predicate } from "effect"

import { changeOf, draftOf } from "../src/features/data/model/retention.ts"
import type { DisplayRecord } from "../src/lib/displayRecord.ts"
import { previewActions } from "../src/preview/actions.ts"
import { createWorld } from "../src/preview/world/console.ts"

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

  it.effect("preview saves with the current revision and refuses a stale one", () =>
    Effect.gen(function*() {
      const world = createWorld("default")
      const save: (input: { row: DisplayRecord; value: string }) => Effect.Effect<unknown, unknown> = previewActions(
        world
      )(
        "changeRetention"
      )
      const [status] = world.fixtures.retention
      const row = { revision: Number(status?.revision), policy: { ...defaultRetention, runs: 30, files: 21 } }

      const saved = yield* save({ row, value: "" })
      const stale = yield* Effect.flip(save({ row, value: "" }))

      assert.deepStrictEqual(saved, { revision: row.revision + 1 })
      assert.isTrue(Predicate.isTagged(stale, "Conflict"))
      assert.deepStrictEqual(world.fixtures.retention[0]?.policy, row.policy)
    }))
})
