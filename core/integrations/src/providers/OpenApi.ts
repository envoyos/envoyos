/**
 * Bind a reviewed OpenAPI route to one owner account. Never trust a caller-supplied request builder.
 * @stability unstable
 * @since 0.0.1
 */
import type { Route } from "@envoyos/protocol/OpenApi"
import { routeInput } from "@envoyos/protocol/OpenApiRoutes"
import { Effect, Redacted, Schema } from "effect"
import { request as http } from "node:http"
import { request as https } from "node:https"

import { IntegrationsConfig } from "../IntegrationsConfig.ts"
import { publicAddress } from "../PublicAddress.ts"
import { type Credential, type Operation, ProviderError } from "./Contract.ts"

/**
 * The reviewed route behind each compiled OpenAPI operation. It is weakly keyed, so an entry lives only as long as its
 * operation and needs no other bound.
 * @internal
 */
export const compiled = new WeakMap<Operation, Route>()

/**
 * Turns a reviewed route into an operation for the host and records the route for `sendRoute`.
 *
 * @internal
 */
export function compileRoute(route: Route, host: string): Operation {
  const operation: Operation = {
    provider: "openapi",
    host,
    name: route.id,
    description: route.description,
    scopes: route.oauth?.required ?? (route.auth ? [route.auth] : []),
    target: "server",
    risk: route.method === "GET" ? "read" : route.method === "DELETE" ? "delete" : "write",
    input: Schema.JsonObject.check(Schema.makeFilter((v) => routeInput(route, v))),
    output: Schema.JsonObject,
    paged: false,
    request: (_, input) => ({
      method: route.method,
      path: route.params.reduce(
        (path, key) => path.replaceAll("{" + key + "}", encodeURIComponent(String(input[key]))),
        route.path
      ),
      query: Object.fromEntries(route.query.filter((k) => Object.hasOwn(input, k)).map((k) => [k, String(input[k])])),
      body: input.body
    })
  }
  compiled.set(operation, route)
  return operation
}

/**
 * Resolves the address a request to this URL connects to. Only a public address passes, except the configured local
 * fixture origin.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const destination = Effect.fnUntraced(function*(url: URL) {
  const local = (yield* IntegrationsConfig).fixtureOrigin
  if (local !== undefined && /^http:\/\/127\.0\.0\.1:\d+$/.test(local)) {
    return { address: "127.0.0.1", port: new URL(local).port, local: true }
  }
  const result = yield* publicAddress(url.hostname)
  if (!result.address) return yield* new ProviderError({ reason: "Denied" })
  return { address: result.address, port: url.port || "443", local: false }
})

/**
 * Sends a compiled route to its own origin with the account's credential and decodes the JSON response. Responses over
 * 2 MiB, slower than 15 seconds or echoing the secret fail.
 *
 * @internal
 */
export const sendRoute = Effect.fn("OpenApi.send")(
  function*(operation: Operation, route: Route, credential: Credential, target: string, input: Schema.JsonObject) {
    if (operation.host !== credential.origin || target !== credential.origin) {
      return yield* new ProviderError({ reason: "Denied" })
    }

    const routeRequest = operation.request(target, input)
    const url = URL.parse(routeRequest.path, credential.origin)

    if (!url || url.origin !== credential.origin || url.pathname !== routeRequest.path || url.search || url.hash) {
      return yield* new ProviderError({ reason: "Denied" })
    }

    for (const [key, value] of Object.entries(routeRequest.query ?? {})) url.searchParams.set(key, String(value))

    const { address, port, local } = yield* destination(url)
    const body = routeRequest.body === undefined ? undefined : Buffer.from(JSON.stringify(routeRequest.body))
    const headers: Record<string, string> = { host: url.host, accept: "application/json" }
    const secret = Redacted.value(credential.token)

    if (route.auth) headers[route.auth] = route.auth === "Authorization" ? "Bearer " + secret : secret
    if (body) {
      headers["content-type"] = "application/json"
      headers["content-length"] = String(body.byteLength)
    }

    const failure = new ProviderError({ reason: operation.risk === "read" ? "Temporary" : "Unknown" })
    const text = yield* Effect.callback<string, ProviderError>((resume, signal) => {
      const open = local ? http : https
      const request = open({
        hostname: address,
        port,
        agent: false,
        servername: url.hostname,
        signal,
        headers,
        method: route.method,
        path: url.pathname + url.search
      }, (response) => {
        const status = response.statusCode ?? 0
        if (status < 200 || status >= 300) {
          response.destroy()
          resume(Effect.fail(
            status >= 500
              ? failure
              : new ProviderError({ reason: status === 401 ? "Unauthorized" : status === 429 ? "Limited" : "Rejected" })
          ))
          return
        }

        const chunks: Array<Buffer> = []
        let bytes = 0
        response.on("error", () => resume(Effect.fail(failure)))
        response.on("data", (chunk: Buffer) => {
          bytes += chunk.length
          if (bytes > 2097152) {
            resume(Effect.fail(failure))
            response.destroy()
          } else chunks.push(chunk)
        })
        response.on("end", () => resume(Effect.succeed(Buffer.concat(chunks).toString("utf8") || "{}")))
      })

      request.on("error", () => resume(Effect.fail(failure)))
      request.end(body)
    }).pipe(Effect.timeout("15 seconds"), Effect.catchTag("TimeoutError", () => Effect.fail(failure)))

    const result = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(text).pipe(
      Effect.mapError(() => failure)
    )

    if (route.auth && JSON.stringify(result).includes(secret)) {
      return yield* failure
    }

    return result
  }
)
