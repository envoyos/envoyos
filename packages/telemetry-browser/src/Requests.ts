/**
 * Aggregate API request durations in the page. Each route and status class keeps one histogram until the telemetry
 * flush drains it, so a chatty screen sends one observation per route instead of one per request.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { durationBoundaries, type observation, type requestStatus } from "@envoyos/protocol/BrowserTelemetry"
import { Effect, Exit } from "effect"
import { HttpClient } from "effect/http"

type Requests = Extract<typeof observation.Type, { readonly _tag: "requests" }>

/**
 * The page's open histograms. `record` adds one finished request and `drain` returns and clears them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Histograms {
  readonly record: (route: string, status: typeof requestStatus.Type, milliseconds: number) => void
  readonly drain: () => Array<Requests>
}

// The server replays each request into its histogram, so one bucket carries at most this many per interval.
const bucketLimit = 1000

// Routes past this many in one interval are dropped, so an unbounded set of paths cannot grow the page's memory.
const routeLimit = 64

/**
 * Make an empty set of histograms.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = (): Histograms => {
  const open = new Map<
    string,
    { route: string; status: typeof requestStatus.Type; buckets: Map<number, [number, number]> }
  >()

  return {
    record: (route, status, milliseconds) => {
      const key = status + " " + route
      let histogram = open.get(key)

      if (!histogram) {
        if (open.size >= routeLimit) return
        histogram = { route, status, buckets: new Map() }
        open.set(key, histogram)
      }

      const value = Math.min(Math.max(0, milliseconds), 3600000)
      const index = durationBoundaries.findIndex((bound) => value <= bound)
      const bucket = index === -1 ? durationBoundaries.length : index
      const [count, sum] = histogram.buckets.get(bucket) ?? [0, 0]

      if (count < bucketLimit) histogram.buckets.set(bucket, [count + 1, sum + value])
    },
    drain: () => {
      const events = [...open.values()].map(({ route, status, buckets }): Requests => ({
        _tag: "requests",
        route,
        status,
        buckets: [...buckets].sort(([left], [right]) => left - right).map((
          [index, [count, sum]]
        ) => [index, count, sum])
      }))

      open.clear()
      return events
    }
  }
}

/**
 * The page's histograms. An app's API client records into them, and the telemetry installed after the app mounts
 * drains them, so requests made before telemetry loads are still counted.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const page: Histograms = make()

// Identifiers would give every record its own series. Keep the shape of the path and drop the values.
const identifier = /^(?:[0-9a-f-]{16,}|[0-9]+|[A-Za-z0-9_-]{24,})$/i

/**
 * The route of a request URL: its method and path, with identifier segments replaced by `:id`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const route = (method: string, url: string) => {
  // A request may still be relative to the client's origin.
  const path = new URL(url, "https://origin.invalid").pathname.split("/").filter(Boolean).slice(0, 6).map((segment) =>
    identifier.test(segment) ? ":id" : segment.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 40)
  )

  return method + " /" + path.join("/").slice(0, 120)
}

/**
 * Time every request of `client` into `histograms`. An interrupted request is not recorded.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const observe = (histograms: Histograms) => (client: HttpClient.HttpClient) =>
  HttpClient.transform(client, (response, request) =>
    Effect.suspend(() => {
      const started = performance.now()

      return response.pipe(Effect.onExit((exit) =>
        Effect.sync(() => {
          if (Exit.hasInterrupts(exit)) return

          const status = Exit.isFailure(exit)
            ? "network"
            : exit.value.status < 300
            ? "2xx"
            : exit.value.status < 400
            ? "3xx"
            : exit.value.status < 500
            ? "4xx"
            : "5xx"

          histograms.record(route(request.method, request.url), status, performance.now() - started)
        })
      ))
    }))
