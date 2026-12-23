// @vitest-environment happy-dom
/**
 * Tests that Home tells a tab whose session ended from one that signed out on purpose.
 */
import { assert, it } from "@effect/vitest"

import { forgetSignedIn, markSignedIn, wasSignedIn } from "../src/lib/sessionMarker.ts"

it("remembers a signed-in tab until it signs out on purpose", () => {
  sessionStorage.clear()
  assert.isFalse(wasSignedIn())

  markSignedIn()
  assert.isTrue(wasSignedIn())

  forgetSignedIn()
  assert.isFalse(wasSignedIn())
})
