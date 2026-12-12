import { assert, describe, it } from "@effect/vitest"
import type { AccountId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { shapeProblem } from "@envoyos/tide-domain/memory/Memory"
import * as DateTime from "effect/DateTime"

const account = "account_01jf8zq3m27ab8c4d5e6f7g8h1" as AccountId
const person = "1866123456789" as XUserId
const post = "1866123456789012345" as XPostId

describe("shapeProblem", () => {
  it.each(
    [
      ["a you fact with no target", { scope: "you", kind: "fact", source: "owner" }, undefined],
      [
        "a you fact naming an account",
        { scope: "you", kind: "fact", source: "owner", account },
        { path: ["account"], issue: "not allowed for scope you" }
      ],
      [
        "an account preference without an account",
        { scope: "account", kind: "preference", source: "owner" },
        { path: ["account"], issue: "required for scope account" }
      ],
      [
        "an account lesson about a post",
        { scope: "account", kind: "lesson", source: "agent", account, post },
        { path: ["post"], issue: "not allowed for scope account" }
      ],
      ["a person fact with a person and an account", {
        scope: "person",
        kind: "fact",
        source: "owner",
        person,
        account
      }, undefined],
      [
        "a person fact without a person",
        { scope: "person", kind: "fact", source: "owner" },
        { path: ["person"], issue: "required for scope person" }
      ],
      [
        "a post example naming a person",
        { scope: "post", kind: "example", source: "owner", post, person },
        { path: ["person"], issue: "not allowed for scope post" }
      ],
      [
        "a brief on a person",
        { scope: "person", kind: "brief", field: "voice", source: "owner", person },
        { path: ["scope"], issue: "a brief is about an account" }
      ],
      [
        "a brief without a field",
        { scope: "account", kind: "brief", source: "owner", account },
        { path: ["field"], issue: "a brief names one of its fields" }
      ],
      [
        "a voice on a preference",
        { scope: "account", kind: "preference", field: "voice", source: "owner", account },
        { path: ["kind"], issue: "a brief field is only on a brief" }
      ],
      ["a person field on an account entry", {
        scope: "account",
        kind: "fact",
        field: "circle",
        source: "owner",
        account
      }, {
        path: ["field"],
        issue: "a person's field is only on a person"
      }],
      [
        "pillars without data",
        { scope: "account", kind: "brief", field: "pillars", source: "owner", account },
        { path: ["data"], issue: "pillars needs its data" }
      ],
      [
        "voice with pillars data",
        {
          scope: "account",
          kind: "brief",
          field: "voice",
          source: "owner",
          account,
          data: { _tag: "pillars", values: ["Effect"] }
        },
        { path: ["data"], issue: "the data does not match the field" }
      ],
      [
        "a goal with its data",
        {
          scope: "account",
          kind: "brief",
          field: "goal",
          source: "owner",
          account,
          data: { _tag: "goal", followers: 10_000, by: DateTime.makeUnsafe("2027-03-01T00:00:00Z") }
        },
        undefined
      ],
      [
        "a chat preference without a quote",
        { scope: "you", kind: "preference", source: "chat" },
        { path: ["quote"], issue: "an entry from chat quotes the owner's words" }
      ],
      ["a chat preference with the owner's words", {
        scope: "you",
        kind: "preference",
        source: "chat",
        quote: "No emojis"
      }, undefined]
    ] as const
  )("%s", (_name, input, expected) => {
    assert.deepStrictEqual(shapeProblem(input), expected)
  })
})
