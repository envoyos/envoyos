import { assert, it } from "@effect/vitest"
import { reject } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Operations"

import { googleOutcome } from "../../src/modules/integrations/Outcomes.ts"

it("reports Google callback failures as fixed result codes", () => {
  assert.strictEqual(googleOutcome(reject("Denied"), true), "cancelled")
  assert.strictEqual(googleOutcome(reject("Denied"), false), "expired")
  assert.strictEqual(googleOutcome(reject("Reauthorize"), false), "incomplete")
  assert.strictEqual(googleOutcome(reject("IdentityChanged"), false), "mismatch")
  assert.strictEqual(googleOutcome(new ProviderError({ reason: "Invalid" }), false), "failed")
  assert.strictEqual(googleOutcome(new Error("token endpoint said something private"), false), "failed")
})
