/**
 * OpenAI-compatible generation and embeddings, plus native image and audio requests.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { wire } from "../../generation/Structured.ts"
import type { GatewayRequest, Profile } from "../../Models.ts"

/**
 * Public OpenAI API prefix.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.succeed("https://api.openai.com/v1")

// Only these accept `dimensions`. Ollama, Google and Cloudflare must return the declared length on their own.
const resizable: ReadonlySet<Profile["provider"]> = new Set(["openai", "openrouter", "compatible"])

/**
 * Builds the wire body for an approved model and mode. An embedding body sends every input of the batch.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function build(profile: Profile, input: GatewayRequest, stream: boolean) {
  const { model, temperature, dimension } = profile
  const { prompt, media, mode, schema } = input
  const tokens = input.maxTokens ?? profile.maxTokens

  if (mode === "embedding") {
    return {
      path: "/embeddings",
      body: {
        model,
        input: input.batch?.inputs ?? [prompt],
        encoding_format: "float",
        ...dimension !== undefined && resizable.has(profile.provider) && { dimensions: dimension }
      }
    }
  }

  if (mode === "image") return { path: "/images/generations", body: { model, prompt, n: 1 } }

  if (mode === "transcription" && media) {
    const form = new FormData()
    const audio = new Blob([new Uint8Array(Buffer.from(media.base64, "base64"))], { type: media.mime })

    form.append("model", model)
    form.append("prompt", prompt)
    form.append("file", audio, media.mime === "audio/wav" ? "sample.wav" : "sample.mp3")

    return { path: "/audio/transcriptions", body: form }
  }

  const content = media ?
    [
      { type: "text", text: prompt },
      { type: "image_url", image_url: { url: "data:" + media.mime + ";base64," + media.base64 } }
    ] :
    prompt

  return {
    path: "/chat/completions",
    body: {
      model,
      stream,
      temperature,
      messages: [
        ...(input.system ? [{ role: "system", content: input.system }] : []),
        { role: "user", content }
      ],
      ...(profile.provider === "openai" ? { max_completion_tokens: tokens } : { max_tokens: tokens }),
      ...stream && { stream_options: { include_usage: true } },
      ...schema &&
        {
          response_format: {
            type: "json_schema",
            json_schema: { name: "response", strict: true, schema: wire("openai", schema) }
          }
        },
      ...input.tools?.length && {
        tools: input.tools.map(({ name, description, input: parameters }) => ({
          type: "function",
          function: { name, description, parameters }
        }))
      }
    }
  }
}
