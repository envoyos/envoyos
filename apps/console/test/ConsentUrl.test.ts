import { assert, describe, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"

import { consentUrl } from "../src/features/connections/model/consentUrl.ts"

const reviewed = "https://auth.example.com/oauth/authorize"

describe("consentUrl", () => {
  it.effect("accepts a sign-in URL on the reviewed origin", () =>
    Effect.gen(function*() {
      const url = yield* consentUrl("https://auth.example.com/oauth/authorize?state=abc", reviewed)

      assert.strictEqual(url, "https://auth.example.com/oauth/authorize?state=abc")
    }))

  it.effect("accepts Console's own address, where a preview sign-in lands", () =>
    Effect.gen(function*() {
      const landing = "http://localhost:4004/accounts?oauth=connected"

      assert.strictEqual(yield* consentUrl(landing, reviewed, "http://localhost:4004"), landing)
      yield* consentUrl(landing, reviewed, "https://console.example.com").pipe(
        expectFailure({ _tag: "UntrustedConsentUrl" })
      )
    }))

  it.effect.each([
    ["another HTTPS host", "https://evil.example.net/oauth/authorize", reviewed],
    ["plain HTTP", "http://auth.example.com/oauth/authorize", reviewed],
    ["embedded credentials", "https://owner:secret@auth.example.com/oauth/authorize", reviewed],
    ["a value that is not a URL", "not a url", reviewed],
    ["a missing review", "https://auth.example.com/oauth/authorize", ""]
  ])(
    "rejects %s",
    ([, url, origin]) => Effect.asVoid(expectFailure(consentUrl(url, origin), { _tag: "UntrustedConsentUrl" }))
  )
})
