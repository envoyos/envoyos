/**
 * The preview's API server, served inside the page. `layer` turns an `HttpApiBuilder` layer into a `fetch` with
 * `HttpRouter.toWebHandler`, and applies each area's network mode before the handler runs. The fetch never calls
 * `globalThis.fetch` and never reaches the network. Give it to the app as `{ _tag: "Preview", fetch }`.
 * @stability unstable
 * @since 0.0.1
 */
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as HttpApi from "effect/http-api/HttpApi"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as Schema from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SubscriptionRef from "effect/SubscriptionRef"

import * as Network from "./Network.ts"
import * as Settings from "./Settings.ts"
import { layerClock, Store } from "./Store.ts"

/**
 * A request reached an endpoint the world does not simulate. Handlers die with it through `unsimulated`; the route
 * test fails on any hit, so a gap in the world never passes unnoticed.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unsimulated extends Schema.TaggedError<Unsimulated>("@envoyos/preview/Transport/Unsimulated")(
  "Unsimulated",
  { group: Schema.String, endpoint: Schema.String }
) {}

/**
 * The handler for an endpoint the world does not simulate yet. It dies with `Unsimulated`, which the server answers
 * as a 500 and the transport records with its other defects.
 *
 * ```ts
 * handlers.handle("export", () => unsimulated("runs", "export"))
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const unsimulated = (group: string, endpoint: string) => Effect.die(new Unsimulated({ group, endpoint }))

/**
 * A request the server answered with a defect: an `Unsimulated` endpoint, a fixture its success schema refused or a
 * handler that threw.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Defect {
  readonly method: string
  readonly path: string
  readonly defect: unknown
}

/**
 * The page's fetch, and every defect and `Unsimulated` hit since the transport started.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Shape {
  readonly fetch: typeof globalThis.fetch
  readonly defects: Effect.Effect<ReadonlyArray<Defect>>
  readonly unsimulated: Effect.Effect<ReadonlyArray<Unsimulated>>
}

/**
 * The preview's transport.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Transport extends Context.Service<Transport, Shape>()("@envoyos/preview/Transport") {}

const offline = () => Promise.reject(new TypeError("Failed to fetch"))

/**
 * What a server layer needs from the surrounding context: its own requirements and its handlers' (`Requires`), less
 * the router and HTTP platform services the transport provides.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Requirements<R> = Exclude<
  | Exclude<R, HttpRouter.HttpRouter | HttpRouter.Request<any, any>>
  | HttpRouter.Request.Only<"Requires", R>
  | HttpRouter.Request.Only<"GlobalRequires", R>,
  Layer.Success<typeof HttpServer.layerServices>
>

/**
 * Serve `api` from `server`, usually `HttpApiBuilder.layer(api)` with the app's group and middleware layers
 * provided. The server may require `Store` and any other service in the surrounding context; it runs on the tab's
 * clock (`layerClock`).
 *
 * Network modes come from the store's settings at request time, per area (the endpoint's group): `slow` waits
 * `Network.slowDelay`, `loading` never answers until the request is aborted, `error` and `denied` answer the
 * endpoint's declared error (`Network.failure`) and `offline` rejects with `TypeError("Failed to fetch")`.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = <Id extends string, Groups extends HttpApiGroup.Constraint, R>(
  api: HttpApi.HttpApi<Id, Groups>,
  server: Layer.Layer<never, never, R>
): Layer.Layer<Transport, never, Requirements<R> | Store> =>
  Layer.effect(
    Transport,
    Effect.gen(function*() {
      const store = yield* Store
      const context = yield* Effect.context<Requirements<R> | Store>()
      const routes = Network.routes(api)
      const defects = yield* Ref.make<ReadonlyArray<Defect>>([])

      // Requests arrive with an absolute URL; the server sees only the path.
      const modeOf = (method: string, url: string) => {
        const route = Network.match(routes, method, new URL(url, "http://preview.invalid").pathname)
        const mode = route
          ? Settings.networkMode(SubscriptionRef.getUnsafe(store.settings), route.group)
          : "normal"

        return { route, mode }
      }

      const record = Effect.fnUntraced(function*(cause: Cause.Cause<unknown>) {
        const request = yield* HttpServerRequest.HttpServerRequest
        const path = new URL(request.originalUrl, "http://preview.invalid").pathname
        // The router also dies with the 500 it answers a defect with; only the defect itself is worth reporting.
        const found = cause.reasons.flatMap((reason) =>
          Cause.isDieReason(reason) && !HttpServerResponse.isHttpServerResponse(reason.defect)
            ? [{ method: request.method, path, defect: reason.defect }]
            : []
        )

        if (found.length > 0) yield* Ref.update(defects, (current) => [...current, ...found])
      })

      // Merged rather than provided, so the middleware's delays also run on the tab's clock, not the default one.
      const app = server.pipe(
        Layer.provideMerge([HttpServer.layerServices, layerClock]),
        Layer.provideMerge(Layer.succeedContext(context))
      ) as unknown as Layer.Layer<never, never, HttpRouter.HttpRouter>

      const { dispose, handler } = HttpRouter.toWebHandler(app, {
        disableLogger: true,
        middleware: Effect.fnUntraced(function*(
          respond: Effect.Effect<
            HttpServerResponse.HttpServerResponse,
            HttpServerError.HttpServerError,
            Scope.Scope | HttpServerRequest.HttpServerRequest
          >
        ) {
          const request = yield* HttpServerRequest.HttpServerRequest
          const { mode, route } = modeOf(request.method, request.originalUrl)

          if (route && (mode === "error" || mode === "denied")) return yield* Network.failure(route, mode)
          if (mode === "loading") return yield* Effect.interruptible(Effect.never)
          if (mode === "slow") yield* Effect.interruptible(Effect.sleep(Network.slowDelay))

          return yield* respond
        }, Effect.tapCause(record))
      })

      yield* Effect.addFinalizer(() => Effect.promise(dispose))

      // A browser rejects an aborted fetch with the signal's reason; the web handler would answer it instead.
      const fetch: typeof globalThis.fetch = (input, init) => {
        const request = new Request(input, init)
        const { signal } = request

        if (modeOf(request.method, request.url).mode === "offline") return offline()
        if (signal.aborted) return Promise.reject(signal.reason)

        return new Promise<Response>((resolve, reject) => {
          const abort = () => reject(signal.reason)

          signal.addEventListener("abort", abort, { once: true })
          handler(request).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort))
        })
      }

      return Transport.of({
        fetch,
        defects: Ref.get(defects),
        unsimulated: Effect.map(
          Ref.get(defects),
          (found) => found.flatMap(({ defect }) => defect instanceof Unsimulated ? [defect] : [])
        )
      })
    })
  )
