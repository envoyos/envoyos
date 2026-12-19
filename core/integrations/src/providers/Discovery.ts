/**
 * Routes account operations to the registered provider.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, type Schema } from "effect"

import { type Credential, type Operation, ProviderError } from "./Contract.ts"
import { adapters } from "./Registry.ts"

/**
 * Resolves immutable provider identity, independent of the display name.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = (provider: Operation["provider"], credential: Credential) =>
  provider === "openapi"
    ? Effect.succeed({ subject: credential.origin, label: credential.origin })
    : adapters[provider].identify(credential)

/**
 * Lists targets visible to a single credential.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = (provider: Operation["provider"], credential: Credential, kind: string, cursor?: string) =>
  provider === "openapi"
    ? kind === "server" && !cursor
      ? Effect.succeed({ targets: [{ id: credential.origin, kind, label: credential.origin }], next: null })
      : Effect.fail(new ProviderError({ reason: "Invalid" }))
    : adapters[provider].discover(credential, kind, cursor)

/**
 * Discards remote URLs and returns only a validated pagination cursor. A provider without a cursor parser cannot page,
 * so it fails `Invalid`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const nextPage = (provider: Operation["provider"], response: Schema.JsonObject, previous?: string | null) => {
  const adapter = provider === "openapi" ? undefined : adapters[provider]

  return adapter && "nextPage" in adapter
    ? adapter.nextPage(response, previous)
    : Effect.fail(new ProviderError({ reason: "Invalid" }))
}
