import { assert, describe, it } from "@effect/vitest"
import { Account } from "@envoyos/tide-domain/accounts/Account"
import { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { briefOf } from "@envoyos/tide-domain/memory/Memory"
import * as DateTime from "effect/DateTime"
import {
  briefValuesOf,
  briefWrites,
  changesOf,
  formOf,
  handleOf
} from "../../../../../src/features/settings/model/accountForm.ts"

const ACCOUNT = new Account({
  id: AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1"),
  userId: UserId.make("user_01jf8zq3m27ab8c4d5e6f7g8h1"),
  xUserId: null,
  handle: "envoy1084",
  colour: "#6461e8",
  role: "main",
  verifiedAt: null,
  createdAt: DateTime.makeUnsafe(0),
  archivedAt: null
})

describe("changesOf", () => {
  it("nothing changed: no changes", () => {
    assert.deepStrictEqual(changesOf(ACCOUNT, formOf(ACCOUNT)), {})
  })

  it("the role and the colour changed: both", () => {
    assert.deepStrictEqual(changesOf(ACCOUNT, { colour: "#e5484d", role: "project" }), {
      colour: "#e5484d",
      role: "project"
    })
  })
})

describe("handleOf", () => {
  it.each([
    ["with an @", "@envoy1084", "envoy1084"],
    ["with spaces", "  envoy1084 ", "envoy1084"],
    ["as it is", "envoy1084", "envoy1084"]
  ])("%s", (_, typed, expected) => {
    assert.strictEqual(handleOf(typed), expected)
  })
})

const BRIEF = briefOf([])
const EMPTY = briefValuesOf(BRIEF)
const TODAY = "2026-12-11"

describe("briefWrites", () => {
  it("writes only the brief fields that changed", () => {
    const brief = { ...BRIEF, focus: "Effect in production" }
    assert.deepStrictEqual(
      briefWrites(ACCOUNT.id, brief, { ...briefValuesOf(brief), voice: "Plain, a little dry." }, TODAY),
      {
        _tag: "Writes",
        writes: [{
          scope: "account",
          account: ACCOUNT.id,
          kind: "brief",
          field: "voice",
          text: "Plain, a little dry.",
          source: "owner"
        }]
      }
    )
  })

  it("turns pillars typed with commas into a list", () => {
    assert.deepStrictEqual(
      briefWrites(ACCOUNT.id, BRIEF, { ...EMPTY, pillars: "Effect, , typed errors,Effect" }, TODAY),
      {
        _tag: "Writes",
        writes: [{
          scope: "account",
          account: ACCOUNT.id,
          kind: "brief",
          field: "pillars",
          text: "Pillars: Effect, typed errors",
          source: "owner",
          data: { _tag: "pillars", values: ["Effect", "typed errors"] }
        }]
      }
    )
  })

  it("refuses a goal date in the past", () => {
    assert.deepStrictEqual(
      briefWrites(ACCOUNT.id, BRIEF, { ...EMPTY, goal: { followers: "5000", by: "2026-12-10" } }, TODAY),
      { _tag: "Refused", field: "goal", problem: "That day has passed. Pick one still to come." }
    )
  })
})
