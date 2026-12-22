import { assert, describe, it } from "@effect/vitest"

import { display } from "../src/lib/displayValue.ts"

const moment = Date.UTC(2026, 11, 22, 9)

describe("display", () => {
  it.each(["lastRejected", "received", "created"])("reads %s as a time", (key) => {
    assert.notStrictEqual(display(key, moment), moment.toLocaleString())
  })

  it("keeps a rejection count a number", () => {
    assert.strictEqual(display("rejected", 3), "3")
  })
})
