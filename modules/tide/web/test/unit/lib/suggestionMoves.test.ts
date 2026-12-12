import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { afterMove } from "../../../src/lib/suggestionMoves.ts"
import { OTHER_SUGGESTION_ID, SUGGESTION_ID, suggestionOf } from "../../fixtures/Suggestions.ts"

const AT = DateTime.makeUnsafe("2026-12-12T09:30:00Z")
const OWNERS = { kind: "post", text: "Typed errors are the docs nobody skips." } as const

describe("afterMove", () => {
  it("keep makes a proposed suggestion kept", () => {
    assert.deepStrictEqual(afterMove([suggestionOf()], { _tag: "Keep", id: SUGGESTION_ID }), [
      suggestionOf({ status: "kept" })
    ])
  })

  it("schedule makes a kept suggestion scheduled at its time", () => {
    assert.deepStrictEqual(
      afterMove([suggestionOf({ status: "kept" })], { _tag: "Schedule", timeZone: "UTC", id: SUGGESTION_ID, at: AT }),
      [suggestionOf({ status: "scheduled", scheduledAt: AT })]
    )
  })

  it("schedule makes a proposed suggestion scheduled at its time", () => {
    assert.deepStrictEqual(
      afterMove([suggestionOf()], { _tag: "Schedule", timeZone: "UTC", id: SUGGESTION_ID, at: AT }),
      [
        suggestionOf({ status: "scheduled", scheduledAt: AT })
      ]
    )
  })

  it("keeps a later reminder through the end of the scheduled local day", () => {
    const at = DateTime.makeUnsafe("2026-12-20T20:00:00Z")
    assert.deepStrictEqual(
      afterMove([suggestionOf()], { _tag: "Schedule", timeZone: "Asia/Kolkata", id: SUGGESTION_ID, at }),
      [
        suggestionOf({
          status: "scheduled",
          scheduledAt: at,
          expiresAt: DateTime.makeUnsafe("2026-12-21T18:29:59.999Z")
        })
      ]
    )
  })

  it("unschedule makes a scheduled suggestion kept with no time", () => {
    assert.deepStrictEqual(
      afterMove([suggestionOf({ status: "scheduled", scheduledAt: AT })], { _tag: "Unschedule", id: SUGGESTION_ID }),
      [suggestionOf({ status: "kept", scheduledAt: null })]
    )
  })

  it("posted takes the suggestion out of the open list", () => {
    assert.deepStrictEqual(afterMove([suggestionOf()], { _tag: "Posted", id: SUGGESTION_ID }), [])
  })

  it("skip takes the suggestion out of the open list", () => {
    assert.deepStrictEqual(afterMove([suggestionOf()], { _tag: "Skip", id: SUGGESTION_ID, reasons: ["notNow"] }), [])
  })

  it("edit keeps the owner's version beside the author's draft", () => {
    assert.deepStrictEqual(afterMove([suggestionOf()], { _tag: "Edit", id: SUGGESTION_ID, draft: OWNERS }), [
      suggestionOf({ yourDraft: OWNERS })
    ])
  })

  it("note keeps the newest note", () => {
    assert.deepStrictEqual(
      afterMove([suggestionOf({ lastNote: "Too long." })], { _tag: "Note", id: SUGGESTION_ID, text: "Shorter hook." }),
      [suggestionOf({ lastNote: "Shorter hook." })]
    )
  })

  it("a move on another id leaves the list as it was", () => {
    assert.deepStrictEqual(afterMove([suggestionOf()], { _tag: "Keep", id: OTHER_SUGGESTION_ID }), [suggestionOf()])
  })
})
