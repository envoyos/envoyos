/**
 * Calls the identity endpoints on the Home origin through the typed contract.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityAccount, identityCeremony, identityOwner } from "@envoyos/api/Identity"
import { Effect } from "effect"
import { FetchHttpClient, type HttpClient } from "effect/http"
import { HttpApi, HttpApiClient } from "effect/http-api"

const api = HttpApi.make("home").add(identityCeremony, identityAccount, identityOwner)

type Client = HttpApiClient.ForApi<typeof api>

/**
 * Runs `call` with a client for this origin. Same-origin fetches send the Home cookie, and a redirect fails.
 *
 * @internal
 */
export const identity = <A, E>(call: (client: Client) => Effect.Effect<A, E, HttpClient.HttpClient>) =>
  HttpApiClient.make(api, { baseUrl: location.origin }).pipe(
    Effect.flatMap(call),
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
