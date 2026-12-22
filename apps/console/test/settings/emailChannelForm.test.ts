/**
 * Tests the email channel form and the registration it sends.
 */
import { assert, it } from "@effect/vitest"
import { DestinationRegistration } from "@envoyos/protocol/Notifications"
import { Schema } from "effect"

import { EmailChannelForm, emailRegistration } from "../../src/features/settings/model/emailChannelForm.ts"

const messages = (input: typeof EmailChannelForm.Encoded) => {
  const result = Schema.toStandardSchemaV1(EmailChannelForm)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("rejects an address the server would refuse, on the address field", () => {
  assert.deepStrictEqual(messages({ address: "alex@", label: "" }), [
    ["address", "Enter an email address such as you@example.com."]
  ])
})

it("labels a channel with its address when the label is blank, and with Email when the address is too long", () => {
  const long = "a".repeat(80) + "@example.com"

  const short = emailRegistration({ address: " alex@example.com ", label: " " })
  const fallback = emailRegistration({ address: long, label: "" })

  assert.deepStrictEqual(short, {
    label: "alex@example.com",
    destination: { kind: "email", address: "alex@example.com" }
  })
  assert.strictEqual(fallback.label, "Email")
  assert.isTrue(Schema.is(DestinationRegistration)(fallback))
})
