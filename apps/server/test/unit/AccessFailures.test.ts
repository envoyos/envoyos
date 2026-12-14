import { assert, it } from "@effect/vitest"
import { AIError } from "@envoyos/ai/Errors"
import { Unauthorized } from "@envoyos/identity/Contract"
import { reject } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Operations"
import { JobError } from "@envoyos/workflows/Jobs"
import { Effect } from "effect"

import { failure as aiFailure } from "../../src/modules/ai/Http.ts"
import { failure as integrationFailure, googleOutcome } from "../../src/modules/integrations/Outcomes.ts"
import { failure as systemFailure } from "../../src/modules/system/Access.ts"

it.effect("returns 401 only for an invalid session so Console keeps the owner signed in", () =>
  Effect.gen(function*() {
    const status = (response: Effect.Success<ReturnType<typeof integrationFailure>>) => response.status

    assert.strictEqual(status(yield* aiFailure(new Unauthorized())), 401)
    assert.strictEqual(status(yield* aiFailure(new AIError({ reason: "Denied" }))), 403)
    assert.strictEqual(status(yield* aiFailure(reject("Denied"))), 403)
    assert.strictEqual(status(yield* integrationFailure(new Unauthorized())), 401)
    assert.strictEqual(status(yield* systemFailure(new Unauthorized())), 401)

    assert.strictEqual(status(yield* integrationFailure(reject("Denied"))), 403)
    assert.strictEqual(status(yield* integrationFailure(reject("Reauthorize"))), 403)
    assert.strictEqual(status(yield* integrationFailure(reject("UnsupportedScope"))), 403)
    assert.strictEqual(status(yield* integrationFailure(new ProviderError({ reason: "Unauthorized" }))), 403)
    assert.strictEqual(status(yield* systemFailure(new JobError({ reason: "Denied" }))), 403)
  }))

it("reports Google callback failures as fixed result codes", () => {
  assert.strictEqual(googleOutcome(reject("Denied"), true), "cancelled")
  assert.strictEqual(googleOutcome(new Unauthorized(), false), "signin")
  assert.strictEqual(googleOutcome(reject("Denied"), false), "expired")
  assert.strictEqual(googleOutcome(reject("Reauthorize"), false), "incomplete")
  assert.strictEqual(googleOutcome(reject("IdentityChanged"), false), "mismatch")
  assert.strictEqual(googleOutcome(new ProviderError({ reason: "Invalid" }), false), "failed")
  assert.strictEqual(googleOutcome(new Error("token endpoint said something private"), false), "failed")
})
