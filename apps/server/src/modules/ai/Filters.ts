/**
 * Suggest collection filters for a Console request with AI.
 * @stability unstable
 * @since 0.0.1
 */
import { reject } from "@envoyos/ai/Errors"
import { generate } from "@envoyos/ai/Gateway"
import type { Principal } from "@envoyos/integrations/Authority"
import { type filterRequest, filterResult } from "@envoyos/protocol/Filters"
import { Effect, Schema } from "effect"

/**
 * Translate a plain-language request into collection filters through the `console-filter` profile. The answer is
 * read as data only: generated SQL, expressions or actions are never executed.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const suggestFilters = Effect.fn("Console.suggestFilters")(
  function*(actor: Principal, input: typeof filterRequest.Type) {
    const response = yield* generate(
      { ...actor, apps: [...actor.apps, "system"] },
      "system",
      {
        key: input.key,
        profile: "console-filter",
        privacy: "internal",
        mode: "structured",
        maxTokens: 600,
        prompt: [
          "Translate the request into filters for a collection. Use only supplied fields. Return no rules if unsupported.",
          "Use one rule per field. Values within a field are alternatives. Set any to true only for OR between fields. Set exclude for negation.",
          "Use text for title or summary substrings. Use app for application. Do not invent values. Use these date presets or YYYY-MM-DD/YYYY-MM-DD inclusive ranges.",
          "Today, Yesterday, Past 3 days, Past week, Past month, Past 3 months, Past 6 months, Past year.",
          JSON.stringify({ fields: input.fields, dateFields: input.dates, request: input.question })
        ].join("\n"),
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["any", "rules"],
          properties: {
            any: { type: "boolean" },
            rules: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["field", "exclude", "values"],
                properties: {
                  field: { type: "string", enum: input.fields },
                  exclude: { type: "boolean" },
                  values: { type: "array", items: { type: "string" } }
                }
              }
            }
          }
        }
      },
      { requireRole: true }
    )
    const result = yield* Schema.decodeUnknownEffect(filterResult)(response.object).pipe(
      Effect.mapError(() => reject("Malformed"))
    )
    if (
      result.rules.some((rule) => !input.fields.includes(rule.field)) ||
      new Set(result.rules.map((r) => r.field)).size !== result.rules.length
    ) return yield* reject("Malformed")
    return result
  }
)
