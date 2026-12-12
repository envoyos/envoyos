import { assert, describe, it } from "@effect/vitest"
import { SuggestionInput } from "@envoyos/tide-domain/suggestions/Suggestion"
import * as Schema from "effect/Schema"

const ACCOUNT = "account_01m9d3xr80f8dr5gymwqvafe69"

describe("SuggestionInput", () => {
  it.each([
    [
      "a reply naming its post: accepted",
      { kind: "reply", draft: { kind: "reply", angle: "Ask how" }, targetPostId: "42" },
      "Success"
    ],
    ["a reply without its post: refused", { kind: "reply", draft: { kind: "reply", angle: "Ask how" } }, "Failure"],
    [
      "a post naming a post: refused",
      { kind: "post", draft: { kind: "post", text: "Ship it" }, targetPostId: "42" },
      "Failure"
    ],
    ["a draft of another kind: refused", { kind: "post", draft: { kind: "quote", text: "Ship it" } }, "Failure"]
  ])("%s", (_name, input, expected) => {
    assert.strictEqual(Schema.decodeUnknownExit(SuggestionInput)({ account: ACCOUNT, ...input })._tag, expected)
  })
})
