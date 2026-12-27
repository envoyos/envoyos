/**
 * The model test's values and the rules that turn them into a one-case evaluation.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { EvaluationRequest } from "@envoyos/protocol/Knowledge"
import { Schema, SchemaGetter } from "effect"

import { isMoney, microdollars } from "./spend.ts"

// The answer only has to show that the model works.
const testTokens = 32

/**
 * The request modes a role test can send.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TestMode = "text" | "structured" | "embedding"

/**
 * The public example each mode sends unless the owner changes it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const examplePrompts: Record<TestMode, string> = {
  text: "Reply with OK.",
  structured: "Return the number 1 as count.",
  embedding: "Search test"
}

/**
 * What the dialog holds: the prompt and the most the test may cost, in dollars. Running the test is the consent.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ModelTestValues = Schema.Struct({
  prompt: Schema.String.check(
    Schema.makeFilter((text) => text.trim() !== "" || "Enter a prompt to send."),
    Schema.makeFilter((text) => text.length <= 2000 || "Use 2,000 characters or fewer.")
  ),
  amount: Schema.String
})

/**
 * The saved role being tested. A local model costs nothing, so it needs no ceiling.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ModelTestContext {
  readonly app: string
  readonly role: string
  readonly model: typeof Profile.Type
  readonly mode: TestMode
  /** The idempotency key of this attempt. Keep it across retries, so a retry after a lost response is not charged twice. */
  readonly key: string
}

/**
 * The most a test of this model may cost, in dollars. The gateway holds the price of a full context before it asks the
 * model, so a lower amount would refuse the test, although the test itself costs a fraction of it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function testCeiling({ context, pricing }: typeof Profile.Type) {
  if (!pricing) return "0.50"

  const output = Math.max(pricing.output, pricing.reasoning ?? 0) * testTokens / 1_000_000
  const input = Math.max(pricing.input, ...pricing.tiers?.map((tier) => tier.input) ?? []) * context / 1_000_000
  const held = (input + output + (pricing.fixed ?? 0)) / 1_000_000

  return Math.max(0.5, Math.ceil(held * 100) / 100).toFixed(2)
}

/**
 * Decode the dialog's values to an evaluation that sends one case to the pinned profile.
 *
 * ```ts
 * import { Option, Schema } from "effect"
 * import { modelTestForm } from "./features/intelligence/model/modelTestForm.ts"
 *
 * declare const model: Parameters<typeof modelTestForm>[0]["model"]
 * const decode = Schema.decodeUnknownOption(
 *   modelTestForm({ app: "tide", role: "drafting", model, mode: "text", key: crypto.randomUUID() })
 * )
 * Option.isNone(decode({ prompt: " ", amount: "0.50" })) // true: the prompt is empty
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const modelTestForm = ({ app, role, model, mode, key }: ModelTestContext) => {
  const remote = model.provider !== "ollama"

  return ModelTestValues.check(
    Schema.makeFilter(({ amount }) =>
      !remote || isMoney(amount) && microdollars(amount) > 0 && microdollars(amount) <= 1_000_000_000 ||
      { path: ["amount"], issue: "Enter an amount above $0 and up to $1,000." }
    )
  ).pipe(
    Schema.decodeTo(EvaluationRequest, {
      decode: SchemaGetter.transform(({ prompt, amount }) => ({
        app,
        profiles: [role],
        pinnedProfile: model.name,
        consent: true as const,
        maxCost: remote ? microdollars(amount) : 0,
        cases: [{
          name: "Console role test",
          input: {
            key,
            profile: role,
            mode,
            prompt: prompt.trim(),
            ...(model.privacy[0] && { privacy: model.privacy[0] }),
            ...(model.revision !== undefined && { revision: model.revision }),
            maxTokens: Math.min(model.maxTokens, testTokens),
            ...(mode === "structured" && {
              schema: {
                type: "object",
                properties: { count: { type: "integer" } },
                required: ["count"],
                additionalProperties: false
              }
            })
          },
          expected: [],
          citations: []
        }]
      })),
      encode: SchemaGetter.transform((request) => ({
        prompt: request.cases[0]?.input.prompt ?? "",
        amount: String(request.maxCost / 1_000_000)
      }))
    })
  )
}
