import { assert, describe, it } from "@effect/vitest"
import type { Frame, Intelligence } from "@envoyos/sdk/Intelligence"
import type { Stream } from "effect"

// An exhaustive switch over the frames a stream delivers needs no `failed` branch.
const label = (frame: Frame): string => {
  switch (frame.type) {
    case "started":
      return frame.profile
    case "text":
      return frame.text
    case "tool":
      return frame.proposal.name
    case "completed":
      return frame.result.text
  }
}

describe("Intelligence", () => {
  it("streams frames without the wire-only failed chunk", () => {
    type Delivered = Stream.Success<ReturnType<Intelligence["Service"]["stream"]>>
    const exact: [Delivered] extends [Frame] ? true : false = true
    const delivered: Frame = { type: "text", text: "Draft" }

    // @ts-expect-error The service fails the stream instead of delivering a `failed` frame.
    const failed: Frame = { type: "failed", reason: "Denied", charge: "uncharged" }

    assert.strictEqual(label(delivered), "Draft")
    assert.isTrue(exact)
    assert.isDefined(failed)
  })
})
