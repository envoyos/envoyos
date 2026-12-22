/**
 * API areas and the failures each network mode answers with. An area is one API group, so the panel lists the same
 * parts of the app the contract does. `error` and `denied` answer the endpoint's own declared error, encoded, so a
 * screen shows the same typed state it would in production.
 * @stability unstable
 * @since 0.0.1
 */
import { Forbidden, Unavailable } from "@envoyos/sdk/Errors"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpApi from "effect/http-api/HttpApi"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Schema from "effect/Schema"

/**
 * How long `slow` waits before answering.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const slowDelay = Duration.millis(2500)

/**
 * One endpoint, how to recognise its requests and the errors it declares by status (its middleware's included).
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Route {
  readonly group: string
  readonly endpoint: string
  readonly method: string
  readonly segments: ReadonlyArray<string>
  readonly errors: ReadonlyMap<number, ReadonlyArray<Schema.Top>>
}

/**
 * A part of the API the panel can send into a mode: one group, with a label for reviewers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Area {
  readonly id: string
  readonly label: string
}

const segmentsOf = (path: string) => path.split("/").filter((segment) => segment.length > 0)

/**
 * Every endpoint of `api`, for `match`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const routes = <Id extends string, Groups extends HttpApiGroup.Constraint>(
  api: HttpApi.HttpApi<Id, Groups>
): ReadonlyArray<Route> => {
  const found: Array<Route> = []

  HttpApi.reflect(api, {
    onGroup: () => {},
    onEndpoint: ({ endpoint, errors, group }) =>
      found.push({
        group: group.identifier,
        endpoint: endpoint.identifier,
        method: endpoint.method,
        segments: segmentsOf(endpoint.path),
        errors
      })
  })

  return found
}

/**
 * The endpoint a request is for, or `undefined` when no endpoint declares it. Path parameters (`:id`) match any one
 * segment, and a literal segment wins over a parameter.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const match = (routes: ReadonlyArray<Route>, method: string, pathname: string): Route | undefined => {
  const segments = segmentsOf(pathname)
  const candidates = routes.filter((route) =>
    route.method === method && route.segments.length === segments.length &&
    route.segments.every((segment, index) => segment.startsWith(":") || segment === segments[index])
  )

  const literals = (route: Route) => route.segments.filter((segment) => !segment.startsWith(":")).length

  return candidates.sort((left, right) => literals(right) - literals(left))[0]
}

/**
 * One area per group of `api`. `labels` names them for reviewers; an unnamed group shows its identifier.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const areas = <Id extends string, Groups extends HttpApiGroup.Constraint>(
  api: HttpApi.HttpApi<Id, Groups>,
  labels: Partial<Record<HttpApiGroup.Identifier<Groups>, string>> = {}
): ReadonlyArray<Area> =>
  Object.keys(api.groups).map((id) => ({ id, label: (labels as Record<string, string | undefined>)[id] ?? id }))

/**
 * The response `route` gives for an `error` or `denied` area: its declared `Unavailable` (503) or `Forbidden` (403),
 * encoded through the endpoint's own error schemas. An endpoint that declares neither still gets the shared error's
 * body, which a client decodes as an undeclared status, so the gap shows.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const failure = Effect.fnUntraced(function*(route: Route, mode: "error" | "denied") {
  const [status, error, shared] = mode === "error"
    ? [503, new Unavailable({}), Unavailable] as const
    : [403, new Forbidden({}), Forbidden] as const

  for (const schema of route.errors.get(status) ?? []) {
    // HttpApi error schemas encode to JSON without services, which `Schema.Top` cannot express.
    const encode = Schema.encodeUnknownEffect(Schema.toCodecJson(schema)) as (
      input: unknown
    ) => Effect.Effect<unknown, Schema.SchemaError>
    const body = yield* Effect.option(encode(error))
    if (body._tag === "Some") return HttpServerResponse.jsonUnsafe(body.value, { status })
  }

  const body = yield* Schema.encodeEffect(Schema.toCodecJson(shared))(error as never).pipe(
    // The shared errors are plain tagged structs; encoding their own instance cannot fail.
    Effect.orDie
  )

  return HttpServerResponse.jsonUnsafe(body, { status })
})
