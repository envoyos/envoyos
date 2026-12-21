/**
 * Display names for account providers.
 * @stability unstable
 * @since 0.0.1
 */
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
 * The name each provider shows in lists, dialogs and filters.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const accountProviders = {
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

/**
 * Whether a raw provider value names a provider this build knows.
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function isAccountProvider(value: string): value is AccountProvider {
  return Object.hasOwn(accountProviders, value)
}

/**
 * The display name of a provider, or the raw value for one this build does not know.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function providerLabel(provider: string): string {
  return isAccountProvider(provider) ? accountProviders[provider] : provider
}
