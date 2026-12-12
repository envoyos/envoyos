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
export const errorType = Schema.Literals([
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
export const location = Schema.Struct({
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
export const traceId = Schema.String.check(Schema.isPattern(/^[0-9a-f]{32}$/))

/**
 * A single measurement. Durations use milliseconds and CLS uses a unitless score.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const observation = Schema.Union([
  Schema.TaggedStruct("duration", {
    operation: Schema.Literals(["TTFB", "LCP", "INP", "FCP", "load", "navigation", "api"]),
    value: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 3600000 }))
  }),
  Schema.TaggedStruct("shift", { value: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100 })) }),
  Schema.TaggedStruct("resource", {}),
  Schema.TaggedStruct("api_failure", {
    status: Schema.Literals(["network", "4xx", "5xx"]),
    traceId: Schema.optionalKey(traceId)
  }),
  Schema.TaggedStruct("error", {
    type: errorType,
    location: Schema.optionalKey(location)
  })
])

/**
 * A deployment revision can be used as one directory component in the private map store.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const browserRevision = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/))

/**
 * One bounded batch belongs to a single authenticated app and release.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const batch = Schema.Struct({
  revision: browserRevision,
  events: Schema.Array(observation).check(Schema.isBetweenLength(1, 16))
})
