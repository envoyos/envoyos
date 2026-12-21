/**
 * Provider labels for setup and inventory.
 * @stability unstable
 * @since 0.0.1
 */
import { providers } from "@envoyos/protocol/ai/Profiles"
import { Schema } from "effect"

const labels = {
  anthropic: "Anthropic",
  google: "Google Gemini",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  cloudflare: "Cloudflare Workers AI",
  compatible: "OpenAI-compatible",
  ollama: "Ollama"
} satisfies Record<typeof providers.Type, string>

/**
 * Keep external account names intact outside the model catalog.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function providerName(id: string) {
  return Schema.is(providers)(id) ? labels[id] : id
}
