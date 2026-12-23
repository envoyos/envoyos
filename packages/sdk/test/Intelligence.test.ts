import { assert, describe, it } from "@effect/vitest"
import { type Frame, generateObject, type Intelligence, testLayer } from "@envoyos/sdk/Intelligence"
import { Effect, Schema, type Stream } from "effect"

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

  it.effect("names the schema issue when a structured answer does not decode", () =>
    Effect.gen(function*() {
      const error = yield* generateObject(
        { role: "summary", key: "summary", input: "Hello", privacy: "private" },
        Schema.Struct({ title: Schema.String })
      ).pipe(Effect.flip)

      assert.strictEqual(error.reason, "Malformed")
      assert.include(error.detail, "title")
    }).pipe(Effect.provide(testLayer({
      summary: {
        model: "test",
        charge: "settled",
        id: "6f0d3c1a-2b4e-4c5d-8e9f-0a1b2c3d4e5f",
        profile: "fast",
        revision: 1,
        provider: "openai",
        text: "",
        object: { heading: "Hello" },
        tools: [],
        reserved: 0,
        cost: 0
      }
    }))))
})
