import { assert, describe, it } from "@effect/vitest"
import { CommaList } from "@envoyos/protocol/CommaList"
import { Schema } from "effect"

const decode = Schema.decodeUnknownSync(CommaList)

describe("CommaList", () => {
  const cases = [
    ["a, b,", ["a", "b"]],
    ["jo-ann@example.org, ops@example.org", ["jo-ann@example.org", "ops@example.org"]],
    [" , ", []]
  ] as const

  it("trims items, drops empty ones and keeps dashes", () => {
    assert.deepStrictEqual(cases.map(([text]) => decode(text)), cases.map(([, items]) => items))
  })
})
