/**
 * Tests the provider and model test forms.
 */
import { assert, it } from "@effect/vitest"
import { Profile } from "@envoyos/protocol/ai/Profiles"
import { Redacted, Schema } from "effect"

import { profileValues } from "../../src/features/intelligence/model/modelDefaults.ts"
import { modelProfileForm } from "../../src/features/intelligence/model/modelProfileForm.ts"
import { modelTestForm } from "../../src/features/intelligence/model/modelTestForm.ts"
import { addProviderForm } from "../../src/features/intelligence/model/providerForm.ts"

const issues = (schema: Schema.Codec<unknown, any>, input: unknown) => {
  const result = Schema.toStandardSchemaV1(schema)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("a new provider needs only a key, and a second one of the same provider gets a free name", () => {
  const form = addProviderForm(["OpenAI"])
  assert.deepStrictEqual(issues(form, { provider: "openai", name: " ", key: "" }), [["key", "Paste an API key."]])

  const connection = Schema.decodeSync(form)({ provider: "openai", name: " Research ", key: " sk-1 " })
  assert.strictEqual(connection.name, "Research")
  assert.strictEqual(Schema.decodeSync(form)({ provider: "openai", name: "", key: "sk-1" }).name, "OpenAI 2")
  assert.strictEqual(Redacted.value(connection.key), "sk-1")
})

const model = Schema.decodeUnknownSync(Profile)({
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
  const form = modelTestForm({ app: "tide", role: "drafting", model, mode: "text", key: "retry-key" })

  assert.deepStrictEqual(issues(form, { prompt: "  ", amount: "0.50" }), [
    ["prompt", "Enter a prompt to send."]
  ])

  const request = Schema.decodeSync(form)({ prompt: " Reply with OK. ", amount: "0.50" })
  assert.strictEqual(request.maxCost, 500_000)
  assert.strictEqual(request.pinnedProfile, "tide-small")
  assert.strictEqual(request.cases[0]?.input.prompt, "Reply with OK.")
  assert.strictEqual(
    Schema.decodeSync(form)({ prompt: "Again", amount: "0.50" }).cases[0]?.input.key,
    "retry-key"
  )
})

it("a new model accepts what installed apps send, and never private data", () => {
  const { privacy } = profileValues({
    name: "smart",
    model: "claude-sonnet-5-5",
    provider: "anthropic",
    entry: undefined,
    current: undefined
  })
  assert.includeMembers([...privacy], ["internal", "confidential"])
  assert.notInclude(privacy, "private")
  assert.notInclude(privacy, "restricted")
})

it("a profile moved to another model drops the old rate, route and vector size", () => {
  const current = Schema.decodeUnknownSync(Profile)({
    ...Schema.encodeSync(Profile)(model),
    connection: "0190a000-0000-7000-8000-000000000001",
    integration: "0190a000-0000-7000-8000-000000000002",
    pricing: { input: 1, output: 5, revision: 1 },
    dimension: 1024
  })
  const form = modelProfileForm({
    current,
    provider: "openai",
    connection: "0190a000-0000-7000-8000-000000000003",
    integration: undefined,
    pricing: undefined,
    rated: true
  })

  const saved = Schema.decodeSync(form)({
    name: "tide-small",
    model: "gpt-5.5-mini",
    context: "200000",
    maxTokens: "1024",
    concurrency: "2",
    modes: ["text"],
    privacy: ["internal"],
    streaming: true,
    tools: false,
    enabled: true,
    dimension: ""
  })

  assert.strictEqual(saved.revision, 2)
  assert.strictEqual(saved.connection, "0190a000-0000-7000-8000-000000000003")
  assert.isUndefined(saved.integration)
  assert.isUndefined(saved.pricing)
  assert.isUndefined(saved.dimension)
})
