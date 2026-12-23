/**
 * Call single JSON endpoints from their contract without `HttpApiClient`. The typed client also loads streaming,
 * multipart and server-sent event support, which a first screen that sends a few JSON requests never uses. Callers
 * need an `HttpClient`: `FetchHttpClient.layer` live, or `layerFetch` with a preview's in-page `fetch`.
 * @stability unstable
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Layer from "effect/Layer"
import * as Record from "effect/Record"
import * as Schema from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"

/**
 * The path parameters and payload an endpoint declares.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Input<Endpoint extends HttpApiEndpoint.ConstraintRequest> =
  & ([Endpoint["~Params"]["Type"]] extends [never] ? {} : { readonly params: Endpoint["~Params"]["Type"] })
  & ([Endpoint["~Payload"]["Type"]] extends [never] ? {} : { readonly payload: Endpoint["~Payload"]["Type"] })

/**
 * Where to send requests. `baseUrl` is prepended to each endpoint path, and `transformClient` adapts the client per
 * call, for example to add a session header.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Options {
  readonly baseUrl: string | URL
  readonly transformClient?: ((client: HttpClient.HttpClient) => HttpClient.HttpClient) | undefined
}

/**
 * Send one request to an endpoint and decode its response.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Caller<Endpoint extends HttpApiEndpoint.ConstraintRequest> = (
  input: Input<Endpoint>
) => Effect.Effect<
  Endpoint["~Success"]["Type"],
  HttpApiEndpoint.Errors<Endpoint> | HttpClientError.HttpClientError | Schema.SchemaError,
  HttpClient.HttpClient
>

const union = (schemas: ReadonlyArray<Schema.Top>) => schemas.length === 1 ? schemas[0]! : Schema.Union(schemas)

type Annotated = { readonly annotations?: Schema.Annotations.Annotations | undefined }

// Mirrors how `HttpApiSchema.status` and the `httpApiStatus` annotation place a status: the newest check wins, then
// the schema, then the key it was declared under.
const declaredStatus = (ast: SchemaAST.AST): number | undefined => {
  const checks: ReadonlyArray<Annotated & { readonly checks?: ReadonlyArray<Annotated> }> = ast.checks ?? []
  for (const check of [...checks].reverse()) {
    for (const annotated of [check, ...[...check.checks ?? []].reverse()]) {
      if (annotated.annotations && "httpApiStatus" in annotated.annotations) {
        return annotated.annotations.httpApiStatus as number | undefined
      }
    }
  }
  if (ast.annotations && "httpApiStatus" in ast.annotations) return ast.annotations.httpApiStatus as number | undefined

  return ast.context?.annotations?.httpApiStatus as number | undefined
}

const byStatus = (schemas: Iterable<Schema.Top>, fallback: number) => {
  const groups = new Map<number, Array<Schema.Top>>()
  for (const schema of schemas) {
    const code = declaredStatus(schema.ast) ?? fallback
    groups.set(code, [...groups.get(code) ?? [], schema])
  }
  return new Map([...groups].map(([code, members]) => [code, Schema.decodeUnknownEffect(union(members))]))
}

/**
 * Build a caller for one endpoint with a JSON payload and JSON responses. It encodes path parameters and the payload
 * with the endpoint's schemas and decodes each response by its status, like `HttpApiClient`: a declared error,
 * including one from the endpoint's middleware, fails with its decoded value; an undeclared status or an error body
 * that does not decode fails with an `HttpClientError`. Streaming, multipart, query and header schemas are not
 * supported; use `HttpApiClient` for those endpoints.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = <const Endpoint extends HttpApiEndpoint.Top>(
  endpoint: Endpoint,
  options: Options
): Caller<Endpoint> => {
  const encodeParams = endpoint.params && Schema.encodeUnknownEffect(endpoint.params)
  const payload = [...endpoint.payload.values()].flatMap(({ schemas }) => schemas)
  const encodePayload = payload.length ? Schema.encodeUnknownEffect(union(payload)) : undefined
  const successes = byStatus(endpoint.success, 200)
  const middlewareErrors = [...endpoint.middlewares].flatMap((key) =>
    [...(key as { readonly error?: ReadonlySet<Schema.Top> }).error ?? []].map((schema) => Schema.toCodecJson(schema))
  )
  const errors = byStatus([...endpoint.error, ...middlewareErrors], 500)

  const decode = Effect.fnUntraced(function*(response: HttpClientResponse.HttpClientResponse) {
    const success = successes.get(response.status)
    if (success) return yield* Effect.flatMap(response.json, success)

    const error = errors.get(response.status)
    if (!error) {
      return yield* new HttpClientError.HttpClientError({
        reason: new HttpClientError.DecodeError({
          request: response.request,
          response,
          description: "undeclared status code"
        })
      })
    }

    const failure = yield* Effect.flatMap(response.json, error).pipe(
      Effect.mapError(() =>
        new HttpClientError.HttpClientError({
          reason: new HttpClientError.StatusCodeError({ request: response.request, response })
        })
      )
    )

    return yield* Effect.fail(failure)
  })

  return Effect.fnUntraced(function*(input: Input<Endpoint>) {
    const { params, payload } = input as { readonly params?: unknown; readonly payload?: unknown }
    let path: string = endpoint.path

    if (encodeParams) {
      const encoded = (yield* encodeParams(params)) as Record<string, string>
      // Dot segments survive encoding and URL normalization would resolve them, as `HttpApiClient` also refuses.
      const dot = Object.keys(encoded).find((name) => encoded[name] === "." || encoded[name] === "..")
      if (dot !== undefined) {
        return yield* new HttpClientError.HttpClientError({
          reason: new HttpClientError.InvalidUrlError({
            request: HttpClientRequest.make(endpoint.method)(endpoint.path),
            description: "Invalid path parameter: " + dot
          })
        })
      }
      path = path.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(encoded[name]!))
    }

    let request = HttpClientRequest.make(endpoint.method)(path).pipe(
      HttpClientRequest.prependUrl(String(options.baseUrl))
    )
    if (encodePayload) {
      request = HttpClientRequest.bodyText(request, JSON.stringify(yield* encodePayload(payload)), "application/json")
    }

    const client = yield* HttpClient.HttpClient
    const response = yield* (options.transformClient ? options.transformClient(client) : client).execute(request)

    return (yield* decode(response)) as Endpoint["~Success"]["Type"]
  }) as Caller<Endpoint>
}

/**
 * Build a caller for every endpoint of a group, keyed by endpoint name. Each endpoint follows the rules of `make`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const group = <const Group extends { readonly endpoints: Readonly<Record<string, HttpApiEndpoint.Top>> }>(
  group: Group,
  options: Options
): {
  readonly [Name in keyof Group["endpoints"]]: Group["endpoints"][Name] extends HttpApiEndpoint.ConstraintRequest
    ? Caller<Group["endpoints"][Name]>
    : never
} => Record.map(group.endpoints, (endpoint) => make(endpoint, options)) as never

/**
 * Keep a caller's declared errors as failures and turn transport and decode errors into defects, as the typed
 * client's atoms do. A screen then handles only the errors the endpoint declares.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const declared = <A, E, R>(
  effect: Effect.Effect<A, E | HttpClientError.HttpClientError | Schema.SchemaError, R>
): Effect.Effect<A, Exclude<E, HttpClientError.HttpClientError | Schema.SchemaError>, R> =>
  effect.pipe(
    Effect.catchIf(
      (error): error is HttpClientError.HttpClientError | Schema.SchemaError =>
        HttpClientError.isHttpClientError(error) || Schema.isSchemaError(error),
      Effect.die
    )
  ) as Effect.Effect<A, Exclude<E, HttpClientError.HttpClientError | Schema.SchemaError>, R>

/**
 * An `HttpClient` that sends through `fetch` instead of `globalThis.fetch`. A preview passes the fetch it serves its
 * API from, so the same callers run against it without touching the network. Each request pins `fetch`, so a `Fetch`
 * provided around the caller cannot send it elsewhere.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layerFetch = (fetch: typeof globalThis.fetch): Layer.Layer<HttpClient.HttpClient> =>
  Layer.effect(
    HttpClient.HttpClient,
    Effect.map(
      HttpClient.HttpClient,
      (client) =>
        HttpClient.transformResponse(
          client,
          (response) => Effect.provideService(response, FetchHttpClient.Fetch, fetch)
        )
    )
  ).pipe(Layer.provide(FetchHttpClient.layer))
