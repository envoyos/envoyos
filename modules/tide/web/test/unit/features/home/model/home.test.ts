import { assert, describe, it } from "@effect/vitest"
import { SuggestionId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import { countsByTab, inOrder, inTab } from "../../../../../src/features/home/model/home.ts"
import { suggestionOf } from "../../../../fixtures/Suggestions.ts"

const id = (n: number) => SuggestionId.make(`suggestion_01jf8zq3m27ab8c4d5e6f7g8h${n}`)
const at = (iso: string) => DateTime.makeUnsafe(iso)
const UNSURE = { by: "text", similarity: 0.7, confidence: "unsure", candidates: [] } as const

describe("inTab", () => {
  it("puts a mention reply under Replies", () => {
    const mention = suggestionOf({ kind: "mentionReply", draft: { kind: "mentionReply", angle: "Thank them." } })
    assert.deepStrictEqual(inTab([mention], "replies"), [mention])
  })

  it("puts an article, a video idea and a visual under Long form", () => {
    const long = [
      suggestionOf({ id: id(1), kind: "article", draft: { kind: "article", title: "T", parts: [{ text: "B" }] } }),
      suggestionOf({ id: id(2), kind: "videoIdea", draft: { kind: "videoIdea", hook: "H", beats: ["B"] } }),
      suggestionOf({ id: id(3), kind: "visual", draft: { kind: "visual", brief: "B" } })
    ]
    assert.deepStrictEqual(inTab([...long, suggestionOf({ id: id(4) })], "long"), long)
  })

  it("lists a kept reply under All", () => {
    const reply = suggestionOf({ kind: "reply", status: "kept", draft: { kind: "reply", angle: "Ask why." } })
    assert.deepStrictEqual(inTab([reply], "all"), [reply])
  })

  it("leaves a kept post out of All", () => {
    assert.deepStrictEqual(inTab([suggestionOf({ status: "kept" })], "all"), [])
  })

  it("lists every kept suggestion under Kept", () => {
    const kept = [
      suggestionOf({ id: id(1), status: "kept" }),
      suggestionOf({ id: id(2), kind: "reply", status: "kept", draft: { kind: "reply", angle: "Ask why." } })
    ]
    assert.deepStrictEqual(inTab([...kept, suggestionOf({ id: id(3) })], "kept"), kept)
  })

  it("leaves an unsure match out of the list", () => {
    assert.deepStrictEqual(inTab([suggestionOf({ match: UNSURE })], "all"), [])
  })
})

describe("inOrder", () => {
  it("orders now before today before week", () => {
    const [week, now, today] = [
      suggestionOf({ id: id(1), priority: "week" }),
      suggestionOf({ id: id(2), priority: "now" }),
      suggestionOf({ id: id(3), priority: "today" })
    ]
    assert.deepStrictEqual(inOrder([week!, now!, today!], "priority"), [now, today, week])
  })

  it("breaks a priority tie by the soonest expiry", () => {
    const later = suggestionOf({ id: id(1), expiresAt: at("2026-12-13T10:00:00Z") })
    const sooner = suggestionOf({ id: id(2), expiresAt: at("2026-12-12T10:00:00Z") })
    assert.deepStrictEqual(inOrder([later, sooner], "priority"), [sooner, later])
  })

  it("breaks an expiry tie by the newest", () => {
    const older = suggestionOf({ id: id(1), createdAt: at("2026-12-10T08:00:00Z") })
    const newer = suggestionOf({ id: id(2), createdAt: at("2026-12-10T09:00:00Z") })
    assert.deepStrictEqual(inOrder([older, newer], "priority"), [newer, older])
  })

  it("orders by creation alone when newest first", () => {
    const urgentOld = suggestionOf({ id: id(1), priority: "now", createdAt: at("2026-12-10T08:00:00Z") })
    const weekNew = suggestionOf({ id: id(2), priority: "week", createdAt: at("2026-12-10T09:00:00Z") })
    assert.deepStrictEqual(inOrder([urgentOld, weekNew], "newest"), [weekNew, urgentOld])
  })
})

describe("countsByTab", () => {
  it("counts each tab", () => {
    assert.deepStrictEqual(
      countsByTab([
        suggestionOf({ id: id(1) }),
        suggestionOf({ id: id(2), kind: "reply", status: "kept", draft: { kind: "reply", angle: "Ask." } }),
        suggestionOf({ id: id(3), kind: "thread", draft: { kind: "thread", parts: [{ text: "A" }, { text: "B" }] } }),
        suggestionOf({ id: id(4), status: "kept" }),
        suggestionOf({ id: id(5), status: "scheduled" })
      ]),
      { all: 3, replies: 1, posts: 1, threads: 1, long: 0, kept: 2 }
    )
  })
})
