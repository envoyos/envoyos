/**
 * Public OAuth clients, protected resource discovery and PKCE endpoints.
 * @stability unstable
 * @since 0.0.1
 */
import { destination } from "@envoyos/integrations/providers/OpenApi"
import { Cache, Effect, Exit, Layer, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { request as http } from "node:http"
import { request as https } from "node:https"
import { isIP } from "node:net"

import { begin, exchange } from "./OAuth.ts"

const metadata = Schema.Struct({
  client_id: Schema.String,
  client_name: Schema.NonEmptyString.check(Schema.isMaxLength(100), Schema.isPattern(/^[^\p{Cc}]+$/u)),
  redirect_uris: Schema.Array(Schema.String),
  token_endpoint_auth_method: Schema.optionalKey(Schema.Literal("none"))
})

const document = Effect.fnUntraced(function*(client: string) {
  const url = new URL(client)
  const target = yield* destination(url).pipe(Effect.orElseSucceed(() => undefined))

  if (!target) return

  // No redirects, ambient credentials or second DNS lookup.
  const body = yield* Effect.callback<string | undefined>((resume, signal) => {
    const outgoing = (target.local ? http : https)({
      hostname: target.address,
      port: target.port,
      servername: url.hostname,
      agent: false,
      signal,
      headers: { host: url.host, accept: "application/json" },
      path: url.pathname
    }, (response) => {
      const chunks: Array<Buffer> = []
      let size = 0

      response.on("error", () => resume(Effect.succeed(undefined)))

      if (response.statusCode !== 200 || !/^application\/json(?:;|$)/i.test(response.headers["content-type"] ?? "")) {
        response.destroy()
        resume(Effect.succeed(undefined))
        return
      }

      response.on("data", (chunk: Buffer) => {
        size += chunk.length
        if (size > 32768) {
          response.destroy()
          resume(Effect.succeed(undefined))
        } else chunks.push(chunk)
      })
      response.on("end", () => resume(Effect.succeed(Buffer.concat(chunks).toString("utf8"))))
    })

    outgoing.on("error", () => resume(Effect.succeed(undefined)))
    outgoing.end()
  }).pipe(Effect.timeout("4 seconds"), Effect.orElseSucceed(() => undefined))

  if (!body) return

  return Schema.decodeUnknownOption(Schema.fromJsonString(metadata))(body).pipe(
    (option) => option._tag === "Some" ? option.value : undefined
  )
})

// Claude Code declares `http://localhost/callback`, so `localhost` counts alongside the IP literals RFC 8252 names.
const isLoopback = (url: URL) =>
  url.protocol === "http:" && ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) && !url.username &&
  !url.password && !url.hash

const identify = Effect.fnUntraced(function*(
  documents: Cache.Cache<string, typeof metadata.Type | undefined>,
  client: string,
  redirect: string
) {
  const target = URL.parse(redirect)

  if (
    !target || target.href !== redirect || target.username || target.password || redirect.includes("#") ||
    ["code", "state", "error", "iss"].some((key) => target.searchParams.has(key))
  ) return

  const loopback = isLoopback(target)

  if (client === "envoyos-desktop") {
    const desktop = loopback && target.hostname !== "localhost" && !!target.port && target.pathname === "/callback"

    return desktop && !target.search ? "Local desktop client" : undefined
  }

  const url = URL.parse(client)

  if (
    !url || url.href !== client || url.protocol !== "https:" || url.port || url.username || url.password ||
    url.search || url.hash ||
    url.pathname === "/" || !url.hostname.includes(".") || isIP(url.hostname) || url.hostname.startsWith("[") ||
    (target.protocol !== "https:" && !loopback)
  ) return

  const published = yield* Cache.get(documents, client)

  if (published?.client_id !== client) return

  const registered = published.redirect_uris.some((uri) => {
    if (uri === redirect) return true
    if (!loopback) return false

    const declared = URL.parse(uri)

    // RFC 8252 section 7.3: a native client picks its loopback port at run time, so only the port may differ.
    return !!declared && isLoopback(declared) && declared.hostname === target.hostname &&
      declared.pathname === target.pathname && declared.search === target.search
  })

  if (registered) return published.client_name
})

const headers = { "cache-control": "no-store", pragma: "no-cache", "referrer-policy": "no-referrer" }
const error = (error: string, status = 400) => HttpServerResponse.jsonUnsafe({ error }, { headers, status })
const duplicate = (params: URLSearchParams) => new Set(params.keys()).size !== params.size

/**
 * Serves protected resource and authorization server metadata, the browser authorize endpoint and the public-client
 * token endpoint for `audience`. Authorize sends the browser to Console's consent page on `consoleOrigin`. Client
 * metadata documents are fetched without redirects or credentials and cached for five minutes, or one minute when
 * unavailable.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const authorizationRoutes = (audience: string, consoleOrigin: string) =>
  Layer.unwrap(Effect.gen(function*() {
    // Repeated authorize requests for one client reuse its document instead of fetching it again.
    const documents = yield* Cache.makeWith(document, {
      capacity: 256,
      timeToLive: (exit) => Exit.isSuccess(exit) && exit.value ? "5 minutes" : "1 minute"
    })

    return routes(audience, consoleOrigin, documents)
  }))

function routes(
  audience: string,
  consoleOrigin: string,
  documents: Cache.Cache<string, typeof metadata.Type | undefined>
) {
  const issuer = new URL(audience).origin
  const resource = Effect.succeed(HttpServerResponse.jsonUnsafe({
    resource: audience,
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"]
  }))
  const authorize = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const query = new URL(request.url, issuer).searchParams
    const clientId = query.get("client_id")
    const redirect = query.get("redirect_uri")
    const challenge = query.get("code_challenge")

    if (
      request.url.length > 8192 || duplicate(query) || !clientId || !redirect ||
      query.get("response_type") !== "code" || query.get("resource") !== audience ||
      query.get("code_challenge_method") !== "S256" || !challenge || !/^[\w-]{43}$/.test(challenge)
    ) return error("invalid_request")
    if (query.get("scope")) return error("invalid_scope")

    const name = yield* identify(documents, clientId, redirect)

    if (!name) return error("invalid_client")

    const nonce = yield* begin({ audience, name, clientId, redirect, challenge, state: query.get("state") })

    if (!nonce) return error("temporarily_unavailable", 503)

    const destination = new URL("/mcp", consoleOrigin)
    destination.searchParams.set("authorize", nonce)

    return HttpServerResponse.redirect(destination.href, { headers, status: 303 })
  }).pipe(
    Effect.tapCause((cause) => Effect.logError("MCP authorization failed", cause)),
    Effect.catch(() => Effect.succeed(error("temporarily_unavailable", 503)))
  )
  const token = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest

    if (
      request.headers.cookie || request.headers.authorization ||
      !/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers["content-type"] ?? "")
    ) return error("invalid_request")

    const body = yield* request.text
    const params = new URLSearchParams(body)

    if (body.length > 8192 || duplicate(params) || params.has("client_secret") || params.has("client_assertion")) {
      return error("invalid_request")
    }
    if (params.get("scope")) return error("invalid_scope")

    const grant = yield* exchange(audience, params)

    return grant ? HttpServerResponse.jsonUnsafe(grant, { headers }) : error("invalid_grant")
  }).pipe(
    Effect.tapCause((cause) => Effect.logError("MCP token exchange failed", cause)),
    Effect.catch(() => Effect.succeed(error("temporarily_unavailable", 503)))
  )

  return Layer.mergeAll(
    HttpRouter.add("GET", "/.well-known/oauth-protected-resource/mcp", resource),
    HttpRouter.add("GET", "/.well-known/oauth-protected-resource", resource),
    HttpRouter.add(
      "GET",
      "/.well-known/oauth-authorization-server",
      Effect.succeed(HttpServerResponse.jsonUnsafe({
        issuer,
        authorization_endpoint: issuer + "/oauth/authorize",
        token_endpoint: issuer + "/oauth/token",
        grant_types_supported: ["authorization_code", "refresh_token"],
        response_types_supported: ["code"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
        client_id_metadata_document_supported: true,
        authorization_response_iss_parameter_supported: true
      }))
    ),
    HttpRouter.add("GET", "/oauth/authorize", authorize),
    HttpRouter.add("POST", "/oauth/token", token)
  )
}
