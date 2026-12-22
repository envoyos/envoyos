/**
 * Tests which webhook signing secrets are accepted.
 */
import { assert, it } from "@effect/vitest"
import { signingSecret } from "@envoyos/integrations/webhooks/Signature"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Redacted } from "effect"
import { randomBytes } from "node:crypto"

it.effect("reads only a whsec_ key with 32 bytes of base64", () =>
  Effect.gen(function*() {
    const bytes = randomBytes(32)

    assert.deepStrictEqual(yield* signingSecret(Redacted.make("whsec_" + bytes.toString("base64"))), bytes)

    for (const key of [bytes.toString("base64"), "secret_" + bytes.toString("base64"), "whsec_short"]) {
      yield* signingSecret(Redacted.make(key)).pipe(expectFailure({ _tag: "WebhookError", reason: "Invalid" }))
    }
  }))
