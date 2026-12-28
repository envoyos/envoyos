/**
 * Anthropic Messages requests use content blocks and native structured output.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Generation from "@envoyos/protocol/ai/Generation"
import { Effect } from "effect"

import { wire } from "../../generation/Structured.ts"
import type { Profile } from "../../Models.ts"

/**
 * Public Anthropic API prefix.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.succeed("https://api.anthropic.com/v1")

/**
 * Builds a Messages request without enabling provider-hosted tool execution.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function build(profile: Profile, input: typeof Generation.GenerationRequest.Type, stream: boolean) {
  const { prompt, media, schema } = input
  const content = media ?
    [
      { type: "image", source: { type: "base64", media_type: media.mime, data: media.base64 } },
      { type: "text", text: prompt }
    ] :
    prompt

  return {
    path: "/messages",
    body: {
      model: profile.model,
      stream,
      temperature: profile.temperature,
      max_tokens: input.maxTokens ?? profile.maxTokens,
      ...(input.system ? { system: input.system } : {}),
      messages: [{ role: "user", content }],
      ...schema && { output_config: { format: { type: "json_schema", schema: wire("anthropic", schema) } } },
      ...input.tools?.length && {
        tools: input.tools.map(({ name, description, input: input_schema }) => ({
          name,
          description,
          input_schema
        }))
      }
    }
  }
}
