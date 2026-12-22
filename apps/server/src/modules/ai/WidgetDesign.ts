/**
 * Generate an editable draft without access to the owner's dashboard or tools.
 * @stability unstable
 * @since 0.0.1
 */
import { reject } from "@envoyos/ai/Errors"
import { generate } from "@envoyos/ai/Gateway"
import type { Principal } from "@envoyos/integrations/Authority"
import { type designRequest, designResult, parts } from "@envoyos/protocol/WidgetDesign"
import { Effect, Schema } from "effect"

/**
 * Generates an editable Home widget draft from the owner's request.
 * @internal
 */
export const designWidget = Effect.fn("Home.designWidget")(
  function*(actor: Principal, input: typeof designRequest.Type) {
    const response = yield* generate(
      { ...actor, apps: [...actor.apps, "system"] },
      "system",
      {
        key: input.key,
        profile: "home-widget",
        privacy: "internal",
        mode: "structured",
        maxTokens: 600,
        prompt: [
          "Design a small desktop widget. Give it a short title (maximum 64 characters) and one to eight blocks with concise nonempty labels (maximum 96 characters).",
          "Use time, date, inbox (unread), approvals and runs for live data. Never invent live readings. Set value to 0 unless the user supplied a percentage from 0 to 100. Use plain text only.",
          JSON.stringify({ request: input.question })
        ].join("\n"),
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["title", "blocks"],
          properties: {
            title: { type: "string" },
            blocks: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["kind", "label", "value"],
                properties: {
                  kind: { type: "string", enum: [...parts] },
                  label: { type: "string" },
                  value: { type: "integer" }
                }
              }
            }
          }
        }
      },
      { requireRole: true }
    )

    return yield* Schema.decodeUnknownEffect(designResult)(response.object).pipe(
      Effect.mapError(() => reject("Malformed"))
    )
  }
)
