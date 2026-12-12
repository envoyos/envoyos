import { assert, describe, it } from "@effect/vitest"
import { windowGate } from "@envoyos/tide-domain/windows/Window"

const FRESH = {
  postAgeMs: 60_000,
  isReply: false,
  circle: "peers",
  reply: null,
  alreadyAnswered: false,
  pingsOn: true
} as const

describe("windowGate", () => {
  it.each(
    [
      ["lets a fresh circle post through", {}, null],
      ["lets a careful person through", { reply: "careful" }, null],
      ["tooOld at 30 minutes", { postAgeMs: 1_800_000 }, "tooOld"],
      ["passes 1 ms before 30 minutes", { postAgeMs: 1_799_999 }, null],
      ["isReply for a reply of theirs", { isReply: true }, "isReply"],
      ["notInCircle without a circle", { circle: null }, "notInCircle"],
      ["replyNever for a never rule", { reply: "never" }, "replyNever"],
      ["answered once the account replied", { alreadyAnswered: true }, "answered"],
      ["pingsOff with pings off", { pingsOn: false }, "pingsOff"]
    ] as const
  )("%s", (_name, change, expected) => {
    assert.strictEqual(windowGate({ ...FRESH, ...change }), expected)
  })
})
