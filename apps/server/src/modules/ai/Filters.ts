import { reject } from "@envoyos/ai/Errors"
import { generate } from "@envoyos/ai/Gateway"
import type { Principal } from "@envoyos/integrations/Authority"
import { type filterRequest, filterResult } from "@envoyos/protocol/Filters"
import { Effect, Schema } from "effect"

/** Interpret one request as data. Never execute generated SQL, expressions or actions.
 * @stability unstable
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
      Effect.mapError(() => reject("Invalid"))
    )
    if (
      result.rules.some((rule) => !input.fields.includes(rule.field)) ||
      new Set(result.rules.map((r) => r.field)).size !== result.rules.length
    ) return yield* Effect.fail(reject("Invalid"))
    return result
  }
)
