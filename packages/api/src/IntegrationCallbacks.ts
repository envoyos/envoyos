/**
 * Public OAuth callbacks for provider accounts and imported APIs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Integrations from "@envoyos/protocol/Integrations"
import { OAuthClientMetadata } from "@envoyos/protocol/OpenApiOAuth"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { Public } from "./Security.ts"

/**
 * The public OAuth endpoints a provider or an imported API calls. The callbacks read no session: the one-use state
 * names the owner, and every outcome redirects to the Console accounts page with a fixed result code.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const integrationCallbacks = HttpApiGroup.make("integrationCallbacks").add(
  HttpApiEndpoint.get("apiClient", "/integrations/openapi/:key/client.json", {
    params: { key: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{43}$/)) },
    success: OAuthClientMetadata
  }).annotate(OpenApi.Summary, "Read the OAuth client metadata of an imported API"),
  HttpApiEndpoint.get("apiCallback", "/integrations/openapi/:key/callback", {
    params: { key: Schema.String },
    query: {
      state: Schema.optionalKey(Schema.String),
      code: Schema.optionalKey(Schema.String),
      iss: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String)
    },
    success: Schema.Void
  }).annotate(OpenApi.Summary, "Complete OAuth sign-in for an imported API"),
  HttpApiEndpoint.get("callback", "/integrations/:provider/callback", {
    params: { provider: Integrations.OAuthProvider },
    query: {
      state: Schema.optionalKey(Schema.String),
      code: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String)
    },
    success: Schema.Void
  }).annotate(OpenApi.Summary, "Complete OAuth sign-in for a provider account")
).middleware(Public)
