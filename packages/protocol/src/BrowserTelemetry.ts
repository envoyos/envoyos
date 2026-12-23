/**
 * Browser measurements and sanitized fault locations. No field accepts free-form messages.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Only built-in exception categories cross the browser boundary.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ErrorType = Schema.Literals([
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "URIError",
  "AggregateError",
  "EvalError",
  "UnhandledRejection",
  "RenderError"
])

/**
 * An emitted Vite script basename and one-based browser coordinates.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ScriptLocation = Schema.Struct({
  file: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,100}\.js$/)),
  line: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000000 })),
  column: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000000 }))
})

/**
 * A trace reference supplied by the API response.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TraceId = Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}$/))

/**
 * Upper bounds of the duration histogram buckets in milliseconds. The last bucket holds everything above them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const durationBoundaries = [10, 25, 50, 100, 200, 500, 1000, 1800, 2500, 4000, 8000, 15000, 30000] as const

/**
 * The status class of a finished API request. `network` is a request that never got a response.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RequestStatus = Schema.Literals(["2xx", "3xx", "4xx", "5xx", "network"])

/**
 * An API route with identifiers replaced by `:id`, such as `GET /system/runs/:id`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RequestRoute = Schema.String.check(
  Schema.isPattern(/^(GET|POST|PUT|PATCH|DELETE) \/[A-Za-z0-9/:._-]{0,120}$/)
)

/**
 * One histogram bucket: its index in `durationBoundaries`, the request count and the summed duration in
 * milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RequestBucket = Schema.Tuple([
  Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: durationBoundaries.length })),
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000 })),
  Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 36000000000 }))
])

/**
 * A single measurement. Durations use milliseconds and CLS uses a unitless score. `requests` is the histogram of one
 * route and status class over one flush interval.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Observation = Schema.Union([
  Schema.TaggedStruct("duration", {
    operation: Schema.Literals(["TTFB", "LCP", "INP", "FCP", "load", "navigation"]),
    value: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 3600000 }))
  }),
  Schema.TaggedStruct("shift", { value: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })) }),
  Schema.TaggedStruct("resource", {}),
  Schema.TaggedStruct("requests", {
    route: RequestRoute,
    status: RequestStatus,
    buckets: Schema.Array(RequestBucket).check(Schema.isBetweenLength(1, durationBoundaries.length + 1))
  }),
  Schema.TaggedStruct("error", {
    type: ErrorType,
    location: Schema.optionalKey(ScriptLocation)
  })
])

/**
 * A deployment revision can be used as one directory component in the private map store.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BrowserRevision = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/))

/**
 * One bounded batch belongs to a single authenticated app and release. `dropped` counts the events the page lost
 * since its last accepted batch: a full queue, a failed send or a refused batch.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Batch = Schema.Struct({
  revision: BrowserRevision,
  events: Schema.Array(Observation).check(Schema.isBetweenLength(1, 16)),
  dropped: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1_000_000 })))
})
