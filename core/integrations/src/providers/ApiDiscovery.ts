/**
 * Discover public OAuth endpoints without following redirects or delegating DNS to the HTTP client.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { outside } from "@envoyos/database/Isolation"
import { type Discovery, type OAuthClientMetadata, oauthEndpoint as endpoint } from "@envoyos/protocol/OpenApiOAuth"
import { Effect, Schema } from "effect"
import { request as http } from "node:http"
import { request as https } from "node:https"

import { IntegrationError, reject } from "../Authority.ts"
import { retryAfterSeconds, tokenFailure } from "../Failures.ts"
import { destination } from "./OpenApi.ts"

const tokenError = Schema.fromJsonString(Schema.Struct({ error: Schema.optionalKey(Schema.String) }))

/**
 * Sends a GET, or a POST with the given body, to a public OAuth endpoint at its resolved address and decodes the JSON
 * response. A GET that finds nothing returns null; responses over 128 KiB or slower than 10 seconds fail.
 *
 * @internal
 */
export const request = Effect.fnUntraced(
  function*(href: string, post?: { body: string; type: string; basic?: string }) {
    const url = endpoint(href)

    if (!url) return yield* reject("Invalid")

    const { address, port, local } = yield* destination(url)

    const result = yield* Effect.callback<
      { status: number; body: string; retryAfter: string | undefined },
      ReturnType<typeof reject>
    >(
      (resume, signal) => {
        const fail = () => resume(Effect.fail(reject("Unavailable")))
        const outgoing = (local ? http : https)({
          hostname: address,
          port,
          servername: url.hostname,
          signal,
          agent: false,
          path: url.pathname + url.search,
          method: post ? "POST" : "GET",
          headers: {
            host: url.host,
            accept: "application/json",
            "user-agent": "EnvoyOS",
            ...post && { "content-type": post.type, "content-length": Buffer.byteLength(post.body) },
            ...post?.basic && { authorization: "Basic " + post.basic }
          }
        }, (response) => {
          const chunks: Array<Buffer> = []
          let size = 0
          response.on("error", fail)
          response.on("data", (part: Buffer) => {
            size += part.length
            if (size > 131072) {
              fail()
              response.destroy()
            } else chunks.push(part)
          })
          response.on(
            "end",
            () =>
              resume(Effect.succeed({
                status: response.statusCode ?? 0,
                body: Buffer.concat(chunks).toString("utf8"),
                retryAfter: response.headers["retry-after"]
              }))
          )
        })

        outgoing.on("error", fail)
        outgoing.end(post?.body)
      }
    )

    if (result.status === 404 && !post) return null
    if ((result.status < 200 || result.status >= 300) && !post) return yield* reject("Unavailable")
    if (result.status < 200 || result.status >= 300) {
      const code = yield* Schema.decodeUnknownEffect(tokenError)(result.body).pipe(
        Effect.map((body) => body.error),
        Effect.orElseSucceed(() => undefined)
      )
      const reason = tokenFailure(result.status, code, "registered")

      return yield* new IntegrationError({
        reason,
        ...reason === "Limited" && { retryAfter: retryAfterSeconds(result.retryAfter) }
      })
    }

    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.JsonObject))(result.body || "{}").pipe(
      Effect.mapError(() => reject("Invalid"))
    )
  },
  Effect.timeout("10 seconds"),
  Effect.mapError((e) => e._tag === "IntegrationError" ? e : reject("Unavailable")),
  outside("oauth.client")
)

const strings = (value: unknown) => Array.isArray(value) ? value.filter((s): s is string => typeof s === "string") : []

const text = (value: unknown) => typeof value === "string" ? value : ""

/**
 * Builds an API's OAuth settings from the owner's input or its discovery documents. The callback path is derived from
 * the reviewed endpoints, so changing any of them yields a new callback.
 *
 * @internal
 */
export const settings = Effect.fnUntraced(function*(api: string, input: typeof Discovery.Type) {
  const { origin } = input

  if (endpoint(origin)?.origin !== origin) return yield* reject("Invalid")

  const manual = !!(input.authorization || input.token)
  let issuer = input.issuer
  let resource = ""
  let metadata: Schema.JsonObject = {}

  if (!manual) {
    if (!issuer) {
      const protectedResource = yield* request(origin + "/.well-known/oauth-protected-resource")

      if (protectedResource) {
        resource = text(protectedResource.resource)
        if (endpoint(resource)?.origin !== origin) return yield* reject("Invalid")
        issuer = strings(protectedResource.authorization_servers)[0] ?? ""
      }
    }

    issuer ||= origin
    const base = endpoint(issuer)

    if (!base || base.search) return yield* reject("Invalid")

    const path = base.pathname.replace(/\/$/, "")
    const response = (yield* request(base.origin + "/.well-known/oauth-authorization-server" + path)) ??
      (yield* request(base.origin + path + "/.well-known/openid-configuration"))

    if (
      !response || response.issuer !== issuer || response.code_challenge_methods_supported !== undefined &&
        !strings(response.code_challenge_methods_supported).includes("S256") ||
      response.response_types_supported !== undefined && !strings(response.response_types_supported).includes("code")
    ) return yield* reject("Invalid")

    metadata = response
  }

  const authorization = manual ? input.authorization : text(metadata.authorization_endpoint)
  const token = manual ? input.token : text(metadata.token_endpoint)
  const revocation = manual ? input.revocation : text(metadata.revocation_endpoint)
  const registration = text(metadata.registration_endpoint)

  issuer ||= endpoint(authorization)?.origin ?? ""

  if (
    !endpoint(issuer) || endpoint(issuer)?.search || !endpoint(authorization) || !endpoint(token) ||
    revocation && !endpoint(revocation) ||
    registration && !endpoint(registration)
  ) return yield* reject("Invalid")

  yield* destination(new URL(authorization)).pipe(Effect.mapError(() => reject("Invalid")))

  const methods = strings(metadata.token_endpoint_auth_methods_supported)
  const scopes = strings(metadata.scopes_supported).filter((s) => /^[\x21\x23-\x5b\x5d-\x7e]{1,512}$/.test(s)).slice(
    0,
    256
  )
  const endpoints = { origin, issuer, authorization, token, revocation, registration, resource }

  return {
    origin,
    issuer,
    authorization,
    token,
    revocation,
    registration,
    resource,
    scopes,
    methods,
    metadata: metadata.client_id_metadata_document_supported === true,
    issuerParameter: metadata.authorization_response_iss_parameter_supported === true,
    callback: issuerCallback(api, endpoints)
  }
})

/**
 * The redirect URI EnvoyOS registers with an imported API's OAuth issuer. Owners register it with the issuer, and the
 * client metadata document's URL derives from it, so the key's inputs, their order and the route are frozen: any
 * change breaks every OAuth client already registered.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function issuerCallback(
  api: string,
  endpoints: {
    readonly origin: string
    readonly issuer: string
    readonly authorization: string
    readonly token: string
    readonly revocation: string
    readonly registration: string
    readonly resource: string
  }
) {
  const { origin, issuer, authorization, token, revocation, registration, resource } = endpoints
  const key = sha256Base64Url(
    JSON.stringify([origin, issuer, authorization, token, revocation, registration, resource])
  )

  return api + "/integrations/openapi/" + key + "/callback"
}

/**
 * Returns the OAuth client metadata document published beside a callback. The document's own URL is the client ID.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function clientDocument(callback: string): typeof OAuthClientMetadata.Type {
  return {
    client_id: callback.replace(/callback$/, "client.json"),
    client_name: "EnvoyOS",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    redirect_uris: [callback],
    token_endpoint_auth_method: "none"
  }
}
