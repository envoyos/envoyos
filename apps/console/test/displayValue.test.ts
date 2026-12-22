/** How record values display. */
import { assert, describe, it } from "@effect/vitest"
import { makeFormat } from "@envoyos/ui/format"

import { display } from "../src/lib/displayValue.ts"

const moment = Date.UTC(2026, 11, 22, 9)
const format = makeFormat({ locale: "en-US", timeZone: "UTC", hourCycle: "h23" })

describe("display", () => {
  it.each(["lastRejected", "received", "created"])("reads %s as a time", (key) => {
    assert.match(display(key, moment, format), /09:00$/)
  })

  it("keeps a rejection count a number", () => {
    assert.strictEqual(display("rejected", 3, format), "3")
  })
})
