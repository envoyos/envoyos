/**
 * Provider labels for setup and inventory.
 * @stability unstable
 * @since 0.0.1
 */
import { providers } from "@envoyos/protocol/ai/Profiles"
import { Option, Schema } from "effect"

const labels = {
  anthropic: "Anthropic",
  google: "Google Gemini",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  cloudflare: "Cloudflare Workers AI",
  compatible: "OpenAI-compatible",
  ollama: "Ollama"
} satisfies Record<typeof providers.Type, string>

const decodeProvider = Schema.decodeUnknownOption(providers)

/**
 * Keep external account names intact outside the model catalog.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function providerName(id: string) {
  return Option.match(decodeProvider(id), { onNone: () => id, onSome: (provider) => labels[provider] })
}
