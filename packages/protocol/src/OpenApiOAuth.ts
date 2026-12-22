/**
 * Owner-reviewed OAuth setup for an imported API.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { ImportApi } from "./OpenApi.ts"

/**
 * Only accept canonical HTTPS URLs. Embedded OAuth parameters could override the reviewed request.
 * @category validation
 * @stability unstable
 * @since 0.0.1
 */
export const oauthEndpoint = (value: unknown) => {
  const url = typeof value === "string" ? URL.parse(value) : null

  if (
    !url || url.protocol !== "https:" || url.port || url.username || url.password || url.hash ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || url.href !== value && url.origin !== value
  ) return

  for (const key of [
    "scope",
    "resource",
    "request",
    "request_uri",
    "response_mode",
    "client_secret",
    "redirect_uri",
    "code_verifier"
  ]) {
    if (url.searchParams.has(key)) return
  }

  return url
}

const url = Schema.String.check(Schema.isMaxLength(2048))

const text = Schema.NonEmptyString.check(Schema.isMaxLength(2048))

const scopes = Schema.Array(Schema.String.check(Schema.isPattern(/^[\x21\x23-\x5b\x5d-\x7e]{1,512}$/))).check(
  Schema.isMaxLength(256)
)

/**
 * Discovery starts at the resource or a specific issuer. Explicit endpoints bypass discovery.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const Discovery = Schema.Struct({
  origin: url,
  issuer: url,
  authorization: url,
  token: url,
  revocation: url
})

/**
 * Public sign-in configuration. No credential can round-trip through this response. `issuerParameter` records that
 * the issuer sends `iss` with each authorization response (RFC 9207), so a callback without it is refused.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ProviderSetup = Schema.Struct({
  ...Discovery.fields,
  callback: url,
  registration: url,
  metadata: Schema.Boolean,
  issuerParameter: Schema.Boolean,
  saved: Schema.Boolean,
  scopes,
  methods: Schema.Array(Schema.String),
  resource: url
})

/**
 * Bind authorization to an exact configuration and set of operations.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ApiConsent = Schema.Struct({
  source: ImportApi,
  discovery: Discovery,
  callback: url,
  scopes,
  mode: Schema.Literals(["saved", "metadata", "register", "manual"]),
  clientId: Schema.optionalKey(text),
  clientSecret: Schema.optionalKey(Schema.Redacted(text)),
  method: Schema.Literals(["none", "client_secret_basic", "client_secret_post"])
})

/**
 * Reconnection always uses the stored client, routes and permissions.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ApiSignIn = Schema.Union([ApiConsent, Schema.Struct({ reconnect: Uuid })])

/**
 * The client metadata document an imported API reads from the client ID URL (draft OAuth Client ID Metadata
 * Document). EnvoyOS is a public client: it authenticates with PKCE, never with a secret.
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const OAuthClientMetadata = Schema.Struct({
  client_id: url,
  client_name: text,
  grant_types: Schema.Array(Schema.Literals(["authorization_code", "refresh_token"])),
  response_types: Schema.Array(Schema.Literal("code")),
  redirect_uris: Schema.Array(url),
  token_endpoint_auth_method: Schema.Literal("none")
})
