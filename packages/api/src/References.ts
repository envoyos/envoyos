/**
 * Owner reference resolution: the title, app and link of records in installed apps, for Home and Console.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Resolutions, ResolveRequest } from "@envoyos/sdk/References"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { HomeOrigin, OwnerSession } from "./Security.ts"

/**
 * Resolves up to 50 references as the owner, in request order. Each provider decides what the owner may see. A
 * provider that does not answer within two seconds falls back to the search index title, marked `stale`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const references = HttpApiGroup.make("references").add(
  HttpApiEndpoint.post("resolve", "/system/references/resolve", {
    payload: ResolveRequest,
    error: operationErrors,
    success: Resolutions
  }).annotate(HomeOrigin, true).annotate(OpenApi.Summary, "Show the title, app and link of up to 50 references")
).middleware(OwnerSession)
