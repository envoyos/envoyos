/**
 * Tests how the browser passkey prompt maps to account errors.
 */
import { afterEach, assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { getAssertion } from "../../src/features/account/atoms/passkeys.ts"

const original = {
  navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  PublicKeyCredential: Object.getOwnPropertyDescriptor(globalThis, "PublicKeyCredential")
}

// Node has no WebAuthn, so the browser's prompt is replaced with one that refuses.
function rejectPrompt(error: unknown) {
  // oxlint-disable-next-line landmines/no-test-doubles -- Node has no navigator.credentials or PublicKeyCredential.
  Object.defineProperties(globalThis, {
    navigator: { configurable: true, value: { credentials: { get: () => Promise.reject(error) } } },
    PublicKeyCredential: { configurable: true, value: { parseRequestOptionsFromJSON: (options: unknown) => options } }
  })
}

afterEach(() => {
  for (const [name, descriptor] of Object.entries(original)) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else Reflect.deleteProperty(globalThis, name)
  }
})

describe("getAssertion", () => {
  it.effect.each([
    ["a dismissed prompt", new DOMException("Not allowed.", "NotAllowedError"), "CeremonyCancelled"],
    ["an aborted prompt", new DOMException("Aborted.", "AbortError"), "CeremonyCancelled"],
    ["a browser that cannot sign", new DOMException("Not supported.", "NotSupportedError"), "PasskeyRequired"]
  ])("fails %s with its tag", ([, error, tag]) =>
    Effect.gen(function*() {
      rejectPrompt(error)

      const failure = yield* Effect.flip(getAssertion({ challenge: "abc" }))

      assert.strictEqual(failure._tag, tag)
    }))
})
