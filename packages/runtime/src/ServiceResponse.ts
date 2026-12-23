/**
 * Verify the identity on every installed service response, including each streamed frame.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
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
import { Reply } from "@envoyos/sdk/Installation"
import { Effect, Option, Schema, SchemaAST, Stream } from "effect"
import type { HttpClientResponse } from "effect/http"

/**
 * The configured issuer did not return a trustworthy response.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class IssuerUnavailable extends Schema.TaggedError<IssuerUnavailable>()("IssuerUnavailable", {}) {}

/**
 * A request the issuer refused for a reason other than access, such as an invalid payload, a missing resource or a
 * conflicting change. Sending the same request again fails the same way.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export type Refusal =
  | Invalid
  | Missing
  | Conflict
  | UploadRejected
  | StaleRelease
  | PayloadTooLarge
  | QuotaExceeded
  | Budget

/** @internal */
export type IssuerFailure =
  | Refusal
  | Unauthorized
  | Forbidden
  | FreshSignInRequired
  | Reauthorize
  | RateLimited
  | Malformed
  | Unavailable

const failures = [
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

const statusOf = (failure: IssuerFailure) => {
  const type = failures.find((type) => failure instanceof type)
  const status = type && SchemaAST.resolve(type.ast)?.httpApiStatus

  return typeof status === "number" ? status : undefined
}

const failureBody = Schema.Union(failures)

// Routes that answer without a body, such as the worker transport, name the class by status alone.
const byStatus = (status: number): IssuerFailure => {
  switch (status) {
    case 401:
      return new Unauthorized()
    case 402:
      return new Budget()
    case 403:
      return new Forbidden()
    case 404:
      return new Missing()
    case 409:
      return new Conflict()
    case 413:
      return new PayloadTooLarge()
    case 429:
      return new RateLimited()
    case 502:
      return new Malformed()
  }

  return status >= 400 && status < 500 ? new Invalid() : new Unavailable()
}

/**
 * Reads the sdk error class from a non-200 issuer response. The body names the class when its status matches the
 * response. Otherwise the status alone decides: an unknown 4xx is `Invalid`, anything else is `Unavailable`.
 * @internal
 */
export const readFailure = (response: HttpClientResponse.HttpClientResponse): Effect.Effect<IssuerFailure> =>
  response.json.pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(failureBody)),
    Effect.option,
    Effect.map((decoded) =>
      Option.getOrElse(
        Option.filter(decoded, (failure) => statusOf(failure) === response.status),
        () => byStatus(response.status)
      )
    )
  )

/**
 * Maps an issuer failure to the installed session's errors: an access refusal is `AccessDenied`, a limit or outage
 * is the retryable `IssuerUnavailable`, and every other refusal keeps its sdk class.
 * @internal
 */
export const sessionFailure = (failure: IssuerFailure): AccessDenied | IssuerUnavailable | Refusal => {
  if (
    failure instanceof Unauthorized || failure instanceof Forbidden || failure instanceof FreshSignInRequired ||
    failure instanceof Reauthorize
  ) return new AccessDenied()

  if (failure instanceof RateLimited || failure instanceof Malformed || failure instanceof Unavailable) {
    return new IssuerUnavailable()
  }

  return failure
}

/**
 * The HTTP status an installed app answers for an installed session failure: 401 for `AccessDenied`, 503 for
 * `IssuerUnavailable`, and each refusal's own status, such as 404 for `Missing` or 402 for `Budget`.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const failureStatus = (failure: AccessDenied | IssuerUnavailable | Refusal) => {
  if (failure instanceof AccessDenied) return 401
  if (failure instanceof IssuerUnavailable) return 503

  return statusOf(failure) ?? 400
}

interface Binding {
  readonly installation: string
  readonly issuer: string
  readonly application: string
  readonly origin: string | undefined
}

const readFrame = Effect.fnUntraced(function*(value: unknown, binding: Binding) {
  const reply = yield* Schema.decodeUnknownEffect(Reply)(value).pipe(Effect.mapError(() => new IssuerUnavailable()))
  if (
    reply._tag === "Unsupported" || reply.installation !== binding.installation || reply.issuer !== binding.issuer ||
    reply.application !== binding.application || (binding.origin !== undefined && reply.origin !== binding.origin)
  ) return yield* new IssuerUnavailable()

  return reply
})

/** @internal */
export const readValue = Effect.fnUntraced(function*(value: unknown, binding: Binding) {
  const reply = yield* readFrame(value, binding)
  if (reply._tag !== "Data" || !reply.allowed) return yield* new IssuerUnavailable()

  return reply.value
})

const readSignal = Effect.fnUntraced(function*(value: unknown, binding: Binding) {
  const reply = yield* readFrame(value, binding)
  if (reply._tag !== "Revoked" && reply._tag !== "Alive" && reply._tag !== "DeviceRevoked") {
    return yield* new IssuerUnavailable()
  }

  return reply
})

// An issuer stream that stays silent for three minutes fails.
const frames = <A>(
  response: HttpClientResponse.HttpClientResponse,
  binding: Binding,
  read: (value: unknown, binding: Binding) => Effect.Effect<A, IssuerUnavailable>
) => {
  if (response.headers["content-type"]?.split(";")[0] !== "application/x-ndjson") {
    return Stream.fail(new IssuerUnavailable())
  }

  return response.stream.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.timeoutOrElse({ duration: "3 minutes", orElse: () => Stream.fail(new IssuerUnavailable()) }),
    Stream.mapEffect((line) => Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(line)),
    Stream.mapEffect((value) => read(value, binding)),
    Stream.mapError(() => new IssuerUnavailable())
  )
}

/** @internal */
export const readStream = (response: HttpClientResponse.HttpClientResponse, binding: Binding) =>
  frames(response, binding, readValue)

/**
 * The `Revoked`, `Alive` and `DeviceRevoked` frames of a watch, each bound to this installation.
 * @internal
 */
export const readSignals = (response: HttpClientResponse.HttpClientResponse, binding: Binding) =>
  frames(response, binding, readSignal)
