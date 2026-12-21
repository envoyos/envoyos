/**
 * Calls the identity endpoints on the Home origin through the typed contract, without the typed client: the sign-in
 * page loads no other API code.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityAccount, identityCeremony, identityOwner } from "@envoyos/api/Identity"
import * as Endpoint from "@envoyos/client/Endpoint"
import { Effect } from "effect"
import { FetchHttpClient, type HttpClient } from "effect/http"

const client = () => {
  const options = { baseUrl: location.origin }

  return {
    identityCeremony: Endpoint.group(identityCeremony, options),
    identityAccount: Endpoint.group(identityAccount, options),
    identityOwner: Endpoint.group(identityOwner, options)
  }
}

type Client = ReturnType<typeof client>

/**
 * Runs `call` with a client for this origin. Same-origin fetches send the Home cookie, and a redirect fails.
 *
 * @internal
 */
export const identity = <A, E>(call: (client: Client) => Effect.Effect<A, E, HttpClient.HttpClient>) =>
  Effect.suspend(() => call(client())).pipe(
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
    Effect.provide(FetchHttpClient.layer)
  )

/**
 * Explains a failure that no form field can fix. A rate limit and a busy server need waiting, not new details.
 *
 * @internal
 */
export function unavailableCopy(error: unknown) {
  if (typeof error !== "object" || error === null || !("_tag" in error)) return undefined
  if (error._tag === "RateLimited") return "Too many attempts. Wait a minute, then try again."
  if (error._tag === "Unavailable") return "The workspace is busy right now. Try again in a moment."
  return undefined
}
