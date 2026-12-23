import { assert, describe, it } from "@effect/vitest"
import { Redacted, Schema } from "effect"

import { WebhookRegistration } from "../src/Webhooks.ts"

const decode = Schema.decodeUnknownSync(Schema.toCodecJson(WebhookRegistration))

describe("WebhookRegistration", () => {
  it("keeps a decoded signing key out of strings, JSON and logs", () => {
    const key = "whsec_" + "k".repeat(43) + "="
    const registration = decode({
      direction: "outgoing",
      label: "Receipts",
      events: ["settings.updated"],
      key,
      app: "alpha",
      destination: "https://relay.example.test/notify"
    })

    assert.notInclude(String(registration.key), key)
    assert.notInclude(JSON.stringify(registration), key)
    assert.strictEqual(Redacted.value(registration.key), key)
    assert.throws(() => decode({ direction: "incoming", label: "x", events: ["a.b"], key: "plain", connection: "x" }))
  })
})
