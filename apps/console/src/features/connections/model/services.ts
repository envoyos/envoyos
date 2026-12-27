/**
 * The services the owner can connect, in the order the connect dialog shows them, and how each one signs in.
 * @stability unstable
 * @since 0.0.1
 */
import { OAuthProvider, TokenProvider } from "@envoyos/protocol/Integrations"

/**
 * Every service the connect dialog offers. `openapi` is any other API the owner has a description of.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const services = [
  "github",
  "google",
  "cloudflare",
  "vercel",
  "posthog",
  "resend",
  "anthropic",
  "workspace",
  "openapi"
] as const

/**
 * Where the owner creates a key, by provider.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const keyPages: Readonly<Record<string, string>> = {
  github: "https://github.com/settings/tokens",
  cloudflare: "https://dash.cloudflare.com/profile/api-tokens",
  vercel: "https://vercel.com/account/settings/tokens",
  posthog: "https://app.posthog.com/settings/user-api-keys",
  resend: "https://resend.com/api-keys",
  anthropic: "https://console.anthropic.com/settings/keys"
}

/**
 * How one account signs in.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SignInMethod =
  | { readonly kind: "oauth"; readonly provider: typeof OAuthProvider.Type }
  | { readonly kind: "token"; readonly provider: typeof TokenProvider.Type }
  | { readonly kind: "posthog" }
  | { readonly kind: "workspace" }

/**
 * The way to sign in to `provider`: its own sign-in page once that is set up here, or a key. `key` asks for a key even
 * so. Google has no keys, so it always uses its sign-in page. An unknown provider has no method.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function signInMethod(
  provider: string,
  configured: ReadonlyArray<string>,
  key: boolean
): SignInMethod | undefined {
  const oauth = OAuthProvider.literals.find((item) => item === provider)
  if (oauth && (oauth === "google" || configured.includes(oauth) && !key)) return { kind: "oauth", provider: oauth }
  if (provider === "posthog") return { kind: "posthog" }
  if (provider === "workspace") return { kind: "workspace" }

  const token = TokenProvider.literals.find((item) => item === provider)

  return token && { kind: "token", provider: token }
}
