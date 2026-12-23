/**
 * The model test's values and the rules that turn them into a one-case evaluation.
 * @stability unstable
 * @since 0.0.1
 */
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { EvaluationRequest } from "@envoyos/protocol/Knowledge"
import { Schema, SchemaGetter } from "effect"

import { isMoney, microdollars } from "./spend.ts"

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
 * What the dialog holds: the prompt, the charge ceiling in dollars and the owner's consent to a paid test.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ModelTestValues = Schema.Struct({
  prompt: Schema.String.check(
    Schema.makeFilter((text) => text.trim() !== "" || "Enter a prompt to send."),
    Schema.makeFilter((text) => text.length <= 2000 || "Use 2,000 characters or fewer.")
  ),
  amount: Schema.String,
  consent: Schema.Boolean
})

/**
 * The saved role being tested. A local model costs nothing, so it needs neither a ceiling nor consent.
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
 * Option.isNone(decode({ prompt: " ", amount: "0.50", consent: true })) // true: the prompt is empty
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
      { path: ["amount"], issue: "Enter a ceiling above $0 and up to $1,000 with up to six decimals." }
    ),
    Schema.makeFilter(({ consent }) =>
      !remote || consent || { path: ["consent"], issue: "Authorize the paid test to run it." }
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
            maxTokens: Math.min(model.maxTokens, 32),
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
        amount: String(request.maxCost / 1_000_000),
        consent: false
      }))
    })
  )
}
