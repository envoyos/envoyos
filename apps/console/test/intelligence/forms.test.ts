/**
 * Tests the provider and model test forms.
 */
import { assert, it } from "@effect/vitest"
import { profile } from "@envoyos/protocol/ai/Profiles"
import { Redacted, Schema } from "effect"

import { modelTestForm } from "../../src/features/intelligence/model/modelTestForm.ts"
import { addProviderForm } from "../../src/features/intelligence/model/providerForm.ts"

const issues = (schema: Schema.Codec<unknown, any>, input: unknown) => {
  const result = Schema.toStandardSchemaV1(schema)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("a new provider needs a name and a key, each reported on its field", () => {
  assert.deepStrictEqual(issues(addProviderForm, { provider: "openai", name: " ", key: "" }), [
    ["name", "Enter a connection name."],
    ["key", "Paste an API key."]
  ])

  const connection = Schema.decodeSync(addProviderForm)({ provider: "openai", name: " Research ", key: " sk-1 " })
  assert.strictEqual(connection.name, "Research")
  assert.strictEqual(Redacted.value(connection.key), "sk-1")
})

const model = Schema.decodeUnknownSync(profile)({
  name: "tide-small",
  provider: "anthropic",
  model: "claude-haiku-5-5",
  apps: ["tide"],
  aliases: [],
  modes: ["text"],
  enabled: true,
  privacy: ["internal"],
  context: 200000,
  maxTokens: 1024,
  streaming: true,
  revision: 2
})

it("a model test rejects an empty prompt and caps a paid test at the entered ceiling", () => {
  const form = modelTestForm({ app: "tide", role: "drafting", model, mode: "text" })

  assert.deepStrictEqual(issues(form, { prompt: "  ", amount: "0.50", consent: true }), [
    ["prompt", "Enter a prompt to send."]
  ])

  const request = Schema.decodeSync(form)({ prompt: " Reply with OK. ", amount: "0.50", consent: true })
  assert.strictEqual(request.maxCost, 500_000)
  assert.strictEqual(request.pinnedProfile, "tide-small")
  assert.strictEqual(request.cases[0]?.input.prompt, "Reply with OK.")
})
