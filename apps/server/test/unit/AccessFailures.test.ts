/**
 * Tests that Google callback failures reach the browser as fixed result codes.
 */
import { assert, it } from "@effect/vitest"
import { reject } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Operations"

import { callbackOutcome } from "../../src/modules/integrations/Outcomes.ts"

it("reports Google callback failures as fixed result codes", () => {
  assert.strictEqual(callbackOutcome(reject("Denied"), true), "cancelled")
  assert.strictEqual(callbackOutcome(reject("Denied"), false), "expired")
  assert.strictEqual(callbackOutcome(reject("Reauthorize"), false), "incomplete")
  assert.strictEqual(callbackOutcome(reject("IdentityChanged"), false), "mismatch")
  assert.strictEqual(callbackOutcome(new ProviderError({ reason: "Invalid" }), false), "failed")
  assert.strictEqual(callbackOutcome(new Error("token endpoint said something private"), false), "failed")
})
