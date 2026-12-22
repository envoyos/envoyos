/**
 * The display names of providers, by kind. An AI model provider and an account provider can share an ID with
 * different names, such as `cloudflare` for Workers AI and for a Cloudflare account.
 * @stability unstable
 * @since 0.0.1
 */
import type { providers } from "@envoyos/protocol/ai/Profiles"
import type { oauthProvider, tokenProvider } from "@envoyos/protocol/Integrations"

/**
 * Every provider an account can come from.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccountProvider =
  | typeof oauthProvider.Type
  | typeof tokenProvider.Type
  | "openapi"
  | "workspace"

/**
 * The name each provider shows in lists, dialogs and filters, by kind.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const providerLabels = {
  model: {
    anthropic: "Anthropic",
    google: "Google Gemini",
    openai: "OpenAI",
    openrouter: "OpenRouter",
    cloudflare: "Cloudflare Workers AI",
    compatible: "OpenAI-compatible",
    ollama: "Ollama"
  } satisfies Record<typeof providers.Type, string>,
  account: {
    openapi: "OpenAPI",
    google: "Google",
    github: "GitHub",
    cloudflare: "Cloudflare",
    vercel: "Vercel",
    resend: "Resend",
    anthropic: "Anthropic",
    workspace: "Workspace",
    posthog: "PostHog"
  } satisfies Record<AccountProvider, string>
}

/**
 * What a provider ID names: an AI model provider or an account provider.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ProviderKind = keyof typeof providerLabels

/**
 * Whether a raw provider value names an account provider this build knows.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function isAccountProvider(value: string): value is AccountProvider {
  return Object.hasOwn(providerLabels.account, value)
}

/**
 * The display name of a provider of `kind`, or the raw value for one this build does not know.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function providerLabel(kind: ProviderKind, id: string): string {
  const labels: Readonly<Record<string, string>> = providerLabels[kind]
  return Object.hasOwn(labels, id) ? labels[id]! : id
}
