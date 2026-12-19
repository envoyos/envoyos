/**
 * Server-owned provider registry. Only PostHog can choose a configured instance.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as anthropic from "./anthropic/Provider.ts"
import * as cloudflare from "./cloudflare/Provider.ts"
import * as github from "./github/Provider.ts"
import * as google from "./google/Provider.ts"
import * as posthog from "./posthog/Provider.ts"
import * as resend from "./resend/Provider.ts"
import * as vercel from "./vercel/Provider.ts"
import * as workspace from "./workspace/Provider.ts"

/**
 * Credential setup selects a provider by name. Its adapter supplies the origin.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const tokenProviders = { anthropic, cloudflare, github, resend, vercel }

/**
 * All adapters support identity verification and target discovery.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const adapters = { google, posthog, workspace, ...tokenProviders } satisfies Record<
  string,
  { readonly identity: "account" | "credential" }
>
