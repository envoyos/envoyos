/**
 * Token connections: provider API keys and the local workspace identity.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { PostHog, TokenConnection } from "@envoyos/protocol/Integrations"
import { Redacted } from "effect"
import { randomUUID } from "node:crypto"

import type { Principal } from "../Authority.ts"
import { adapters, tokenProviders } from "../providers/Registry.ts"
import { save } from "./Save.ts"

/**
 * Grants a revocable local workspace identity without accepting a caller-supplied token.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workspace = (principal: Principal) => save(principal, {
  provider: "workspace",
  origin: adapters.workspace.origin,
  label: "EnvoyOS",
  token: { access: randomUUID() },
  expires: null,
  scopes: []
})

/**
 * Verifies a token against the adapter's approved origin before sealing it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const connectToken = (principal: Principal, request: typeof TokenConnection.Type | typeof PostHog.Type) =>
  save(principal, {
    provider: "provider" in request ? request.provider : "posthog",
    origin: "provider" in request ? tokenProviders[request.provider].origin : request.origin,
    label: request.label,
    token: { access: Redacted.value(request.key) },
    expires: null,
    scopes: []
  }, request.reconnect)
