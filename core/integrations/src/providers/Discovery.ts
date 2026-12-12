/**
 * Routes account operations to the registered provider.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Schema } from "effect"

import type { Credential, Operation } from "./Contract.ts"
import { adapters } from "./Registry.ts"

/**
 * Resolves immutable provider identity, independent of the display name.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = (provider: Operation["provider"], credential: Credential) =>
  adapters[provider].identify(credential)

/**
 * Lists targets visible to a single credential.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = (provider: Operation["provider"], credential: Credential, kind: string, cursor?: string) =>
  adapters[provider].discover(credential, kind, cursor)

/**
 * Discards remote URLs and returns only a validated pagination cursor.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const nextPage = (provider: Operation["provider"], response: Schema.JsonObject, previous?: string | null) =>
  provider === "google" ? adapters.google.nextPage(response) : adapters.posthog.nextPage(response, previous)
