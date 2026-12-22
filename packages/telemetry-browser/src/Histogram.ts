/**
 * Turn request samples into one duration histogram per route and status class, so a chatty screen sends one
 * observation per route instead of one per request.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { durationBoundaries, type observation, type requestStatus } from "@envoyos/protocol/BrowserTelemetry"

import type { Sample } from "./Requests.ts"

type Requests = Extract<typeof observation.Type, { readonly _tag: "requests" }>

// The server replays each request into its histogram, so one bucket carries at most this many per interval.
const bucketLimit = 1000

// Routes past this many in one interval are dropped, so an unbounded set of paths cannot grow one batch.
const routeLimit = 64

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

const statusClass = (status: number | undefined): typeof requestStatus.Type =>
  status === undefined ? "network" : status < 300 ? "2xx" : status < 400 ? "3xx" : status < 500 ? "4xx" : "5xx"

/**
 * Aggregate samples into `requests` observations. Each bucket holds its count and summed milliseconds.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const aggregate = (samples: ReadonlyArray<Sample>): Array<Requests> => {
  const open = new Map<string, Requests & { readonly counts: Map<number, [number, number]> }>()

  for (const sample of samples) {
    const status = statusClass(sample.status)
    const path = route(sample.method, sample.url)
    const key = status + " " + path
    let histogram = open.get(key)

    if (!histogram) {
      if (open.size >= routeLimit) continue
      histogram = { _tag: "requests", route: path, status, buckets: [], counts: new Map() }
      open.set(key, histogram)
    }

    const value = Math.min(Math.max(0, sample.milliseconds), 3600000)
    const index = durationBoundaries.findIndex((bound) => value <= bound)
    const bucket = index === -1 ? durationBoundaries.length : index
    const [count, sum] = histogram.counts.get(bucket) ?? [0, 0]

    if (count < bucketLimit) histogram.counts.set(bucket, [count + 1, sum + value])
  }

  return [...open.values()].map(({ route, status, counts }) => ({
    _tag: "requests",
    route,
    status,
    buckets: [...counts].sort(([left], [right]) => left - right).map(([index, [count, sum]]) => [index, count, sum])
  }))
}
