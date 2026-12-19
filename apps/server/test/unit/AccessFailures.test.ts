import { assert, it } from "@effect/vitest"
import { Unauthorized } from "@envoyos/identity/Contract"
import { reject } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Operations"
import { JobError } from "@envoyos/workflows/Jobs"
import { Effect } from "effect"

import { googleOutcome } from "../../src/modules/integrations/Outcomes.ts"
import { failure as systemFailure } from "../../src/modules/system/Access.ts"

it.effect("returns 401 only for an invalid session so Console keeps the owner signed in", () =>
  Effect.gen(function*() {
    const status = (response: Effect.Success<ReturnType<typeof systemFailure>>) => response.status

    assert.strictEqual(status(yield* systemFailure(new Unauthorized())), 401)
    assert.strictEqual(status(yield* systemFailure(new JobError({ reason: "Denied" }))), 403)
  }))

it("reports Google callback failures as fixed result codes", () => {
  assert.strictEqual(googleOutcome(reject("Denied"), true), "cancelled")
  assert.strictEqual(googleOutcome(reject("Denied"), false), "expired")
  assert.strictEqual(googleOutcome(reject("Reauthorize"), false), "incomplete")
  assert.strictEqual(googleOutcome(reject("IdentityChanged"), false), "mismatch")
  assert.strictEqual(googleOutcome(new ProviderError({ reason: "Invalid" }), false), "failed")
  assert.strictEqual(googleOutcome(new Error("token endpoint said something private"), false), "failed")
})
