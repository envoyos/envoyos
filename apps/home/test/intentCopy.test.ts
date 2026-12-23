/**
 * Tests what the intent page tells the owner when sending to an app failed.
 */
import { assert, it } from "@effect/vitest"

import { dispatchFailure } from "../src/features/intents/model/intentCopy.ts"

it("names the app that is gone or refused, and leaves a moved-on request to the reloaded page", () => {
  assert.deepStrictEqual(
    ["Missing", "Forbidden", "Conflict", undefined].map((tag) => dispatchFailure(tag, "Notes")),
    [
      "Notes is no longer installed. Pick another app.",
      "Notes can’t take this item. Pick another app.",
      undefined,
      "Couldn’t send it to Notes. Check the connection and try again."
    ]
  )
})
