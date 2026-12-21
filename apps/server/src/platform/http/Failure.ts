/**
 * The mechanism that turns domain failures into the typed HTTP errors in `@envoyos/sdk/Errors`. Each module owns
 * its domain's mapper in `modules/<domain>/Failure.ts` and passes it to {@link declare}. Known failures become
 * declared error classes, which `HttpApiBuilder` encodes with their status. Everything else dies, so Ingress reports
 * and logs it once and answers 503.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  Budget,
  Conflict,
  Forbidden,
  FreshSignInRequired,
  Invalid,
  Malformed,
  Missing,
  PayloadTooLarge,
  QuotaExceeded,
  RateLimited,
  Reauthorize,
  StaleRelease,
  Unauthorized,
  Unavailable,
  UploadRejected
} from "@envoyos/sdk/Errors"
import { Effect, Schema, SchemaAST } from "effect"
import { HttpServerError, HttpServerResponse } from "effect/http"

import { RequestId } from "./RequestId.ts"

const wire = [
  Invalid,
  Unauthorized,
  Forbidden,
  FreshSignInRequired,
  Reauthorize,
  Missing,
  Conflict,
  UploadRejected,
  StaleRelease,
  PayloadTooLarge,
  QuotaExceeded,
  Budget,
  RateLimited,
  Malformed,
  Unavailable
] as const

/**
 * Any typed HTTP error from `@envoyos/sdk/Errors`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Wire = InstanceType<typeof wire[number]>

const isWire = <E>(error: E): error is Extract<E, Wire> => wire.some((declared) => error instanceof declared)

/**
 * Keeps the failures `map` recognizes and turns every other failure into a defect, so Ingress reports and logs it
 * once and answers `503 Unavailable`. An sdk error that the effect already fails with keeps its own type, so an
 * endpoint declares only the classes its handler can raise. Combine mappers with `??`. Start with
 * {@link passthrough} only when the effect's error type is too wide to name those classes.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const declare =
  <W extends Wire>(map: (error: unknown) => W | undefined) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, W | Extract<E, Wire>, R> =>
    Effect.catch(effect, (error): Effect.Effect<never, W | Extract<E, Wire>> => {
      if (isWire(error)) return Effect.fail(error)

      const declared = map(error)

      return declared === undefined ? Effect.die(error) : Effect.fail(declared)
    })

/**
 * Answers a typed HTTP error on a route outside the `HttpApi` groups the way `HttpApiBuilder` would: the body is the
 * class's encoded form with the request ID, and the status is its `httpApiStatus` annotation. `RateLimited` also sets
 * `retry-after`. A value that does not encode dies, so Ingress reports it and answers 503.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const respond = Effect.fnUntraced(function*(error: Wire, requestId: string) {
  for (const declared of wire) {
    if (!(error instanceof declared)) continue

    // A declared error encodes with its own class, so a failure here is a defect in that declaration.
    const encoded = yield* Effect.orDie(Schema.encodeUnknownEffect(declared)(error))
    const status = SchemaAST.resolve(declared.ast)?.httpApiStatus
    if (typeof status !== "number") return yield* Effect.die(error)

    const retry = error instanceof RateLimited && error.retryAfter !== undefined
      ? { "retry-after": String(error.retryAfter) }
      : undefined

    return HttpServerResponse.jsonUnsafe({ ...encoded, requestId }, { status, headers: retry })
  }

  return yield* Effect.die(error)
})

/**
 * Answers every sdk error a route outside the `HttpApi` groups fails with through {@link respond}, with the request
 * ID Ingress assigned. Every other failure dies, so Ingress reports it once and answers 503.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const answer = <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A | HttpServerResponse.HttpServerResponse, never, R> =>
  Effect.catch(effect, (error) =>
    Effect.gen(function*() {
      const declared = passthrough(error)
      if (declared === undefined) return yield* Effect.die(error)

      return yield* respond(declared, yield* RequestId)
    }))

/**
 * Maps a body read past the limit Ingress or the middleware set to `PayloadTooLarge`, which covers chunked requests
 * that declared no length.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const tooLarge = (error: unknown) =>
  HttpServerError.isHttpServerError(error) && error.reason._tag === "RequestParseError" &&
    error.reason.reason === "BodyTooLarge"
    ? new PayloadTooLarge()
    : undefined

/**
 * Keeps an sdk error unchanged, since core fails with those classes directly. A body read past the limit Ingress set
 * becomes `PayloadTooLarge`, which covers chunked requests that declared no length.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const passthrough = (error: unknown): Wire | undefined => {
  for (const declared of wire) {
    if (error instanceof declared) return error
  }

  return tooLarge(error)
}
