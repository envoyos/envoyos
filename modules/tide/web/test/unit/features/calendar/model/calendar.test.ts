import { assert, describe, it } from "@effect/vitest"
import { AccountId, SuggestionId } from "@envoyos/tide-domain/Ids"
import { WeekPlan } from "@envoyos/tide-domain/plan/Plan"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as DateTime from "effect/DateTime"
import {
  calendarSearch,
  draftsOf,
  firstShown,
  linksOf,
  postsOf,
  proposedOf,
  weeksShown
} from "../../../../../src/features/calendar/model/calendar.ts"

const ACCOUNT = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1")
const ID = SuggestionId.make("suggestion_01jf8zq3m27ab8c4d5e6f7g8h1")
const NINE = Date.UTC(2026, 11, 10, 9)

const suggestion = (fields: Partial<ConstructorParameters<typeof Suggestion>[0]>) =>
  new Suggestion({
    id: ID,
    accountId: ACCOUNT,
    kind: "post",
    status: "kept",
    draft: { kind: "post", text: "Typed errors are documentation." },
    yourDraft: null,
    why: null,
    priority: "today",
    targetPostId: null,
    targetAuthorId: null,
    suggestedAt: null,
    scheduledAt: null,
    expiresAt: DateTime.makeUnsafe(0),
    postedPostId: null,
    postedAt: null,
    match: null,
    outcome: null,
    origin: { kind: "server", reason: "test" },
    lastNote: null,
    createdAt: DateTime.makeUnsafe(0),
    updatedAt: DateTime.makeUnsafe(0),
    ...fields
  })

describe("calendarSearch", () => {
  it.each([
    ["a day and a view", { week: "2026-12-07", view: "3day" }, { week: "2026-12-07", view: "3day" }],
    ["nothing", {}, {}],
    ["a day that doesn't exist is dropped", { week: "2026-13-40", view: "day" }, { view: "day" }],
    ["a day written another way is dropped", { week: "7 Dec 2026" }, {}],
    ["an unknown view is dropped", { week: "2026-12-07", view: "month" }, { week: "2026-12-07" }]
  ])("%s", (_, search, expected) => {
    assert.deepStrictEqual(calendarSearch(search), expected)
  })
})

describe("firstShown", () => {
  it.each(
    [
      ["a week starts on its Monday", "week", new Date(2026, 11, 7)],
      ["3 days start on the day", "3day", new Date(2026, 11, 10)],
      ["a day is the day", "day", new Date(2026, 11, 10)]
    ] as const
  )("%s", (_, view, expected) => {
    assert.deepStrictEqual(firstShown(new Date(2026, 11, 10, 15), view), expected)
  })
})

describe("weeksShown", () => {
  it.each([
    ["a week: its Monday", new Date(2026, 11, 7), 7, ["2026-12-07"]],
    ["3 days across a Sunday: both weeks", new Date(2026, 11, 12), 3, ["2026-12-07", "2026-12-14"]],
    ["the 14-day list from a Wednesday: three weeks", new Date(2026, 11, 9), 14, [
      "2026-12-07",
      "2026-12-14",
      "2026-12-21"
    ]]
  ])("%s", (_, first, days, expected) => {
    assert.deepStrictEqual(weeksShown(first, days), expected)
  })
})

describe("postsOf", () => {
  it("a scheduled post keeps its suggestion's id; a posted one without one gets its own", () => {
    const plan = new WeekPlan({
      accountId: ACCOUNT,
      timeZone: "UTC",
      days: [{
        day: "2026-12-10",
        gap: false,
        posts: [
          {
            suggestionId: ID,
            kind: "post",
            text: "Planned",
            at: DateTime.makeUnsafe(NINE),
            posted: false,
            original: true,
            warnings: [],
            partOf: []
          },
          {
            suggestionId: null,
            kind: "reply",
            text: "Typed",
            at: DateTime.makeUnsafe(NINE + 3_600_000),
            posted: true,
            original: false,
            warnings: [],
            partOf: []
          }
        ]
      }]
    })
    assert.deepStrictEqual(postsOf(plan), [
      { id: ID, accountId: ACCOUNT, at: NINE, state: "scheduled", text: "Planned", original: true },
      {
        id: `posted:${ACCOUNT}:${NINE + 3_600_000}`,
        accountId: ACCOUNT,
        at: NINE + 3_600_000,
        state: "posted",
        text: "Typed",
        original: false
      }
    ])
  })
})

describe("draftsOf", () => {
  it("a kept post with no time is a draft, with the owner's text", () => {
    assert.deepStrictEqual(draftsOf([suggestion({ yourDraft: { kind: "post", text: "Edited" } })]), [
      { id: ID, accountId: ACCOUNT, text: "Edited", original: true }
    ])
  })

  it("a kept reply is no draft", () => {
    assert.deepStrictEqual(
      draftsOf([suggestion({ kind: "reply", draft: { kind: "reply", angle: "Agree, with a story." } })]),
      []
    )
  })

  it.each([
    ["a proposed suggestion", { status: "proposed" as const }],
    ["a scheduled suggestion", { status: "scheduled" as const, scheduledAt: DateTime.makeUnsafe(NINE) }]
  ])("%s is no draft", (_, fields) => {
    assert.deepStrictEqual(draftsOf([suggestion(fields)]), [])
  })
})

describe("proposedOf", () => {
  it("a proposed suggestion with a suggested time is a proposed block there", () => {
    assert.deepStrictEqual(proposedOf([suggestion({ status: "proposed", suggestedAt: DateTime.makeUnsafe(NINE) })]), [
      {
        id: ID,
        accountId: ACCOUNT,
        at: NINE,
        state: "proposed",
        text: "Typed errors are documentation.",
        original: true
      }
    ])
  })

  it.each([
    ["no suggested time", { status: "proposed" as const }],
    ["kept already", { status: "kept" as const, suggestedAt: DateTime.makeUnsafe(NINE) }]
  ])("%s: none", (_, fields) => {
    assert.deepStrictEqual(proposedOf([suggestion(fields)]), [])
  })
})

describe("linksOf", () => {
  it("joins a planned post and the suggestion it is part of once, however both name the link", () => {
    const quote = SuggestionId.make("suggestion_01jf8zq3m27ab8c4d5e6f7g8h2")
    const plan = new WeekPlan({
      accountId: ACCOUNT,
      timeZone: "UTC",
      days: [{
        day: "2026-12-10",
        gap: false,
        posts: [{
          suggestionId: ID,
          kind: "post",
          text: "Planned",
          at: DateTime.makeUnsafe(NINE),
          posted: false,
          original: true,
          warnings: [],
          partOf: [quote]
        }]
      }]
    })
    const open = suggestion({ id: quote, kind: "quote", links: [{ type: "partOf", id: ID }] })

    assert.deepStrictEqual(linksOf([plan], [open]), [{ from: ID, to: quote }])
  })
})
