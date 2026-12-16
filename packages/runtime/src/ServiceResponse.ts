/**
 * Verify the identity on every installed service response, including each streamed frame.
 * @stability unstable
 * @since 0.0.1
 */
import { Reply } from "@envoyos/sdk/Installation"
import { Effect, Schema, Stream } from "effect"
import type { HttpClientResponse } from "effect/http"

/**
 * The configured issuer did not return a trustworthy response.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class IssuerUnavailable extends Schema.TaggedError<IssuerUnavailable>()("IssuerUnavailable", {}) {}

interface Binding {
  readonly installation: string
  readonly issuer: string
  readonly application: string
  readonly origin: string | undefined
}

/** @internal */
export const readValue = Effect.fnUntraced(function*(value: unknown, binding: Binding) {
  const reply = yield* Schema.decodeUnknownEffect(Reply)(value).pipe(Effect.mapError(() => new IssuerUnavailable()))
  if (
    reply._tag !== "Data" || !reply.allowed || reply.installation !== binding.installation ||
    reply.issuer !== binding.issuer || reply.application !== binding.application ||
    (binding.origin !== undefined && reply.origin !== binding.origin)
  ) return yield* new IssuerUnavailable()

  return reply.value
})

/** @internal */
export function readStream(response: HttpClientResponse.HttpClientResponse, binding: Binding) {
  if (response.headers["content-type"]?.split(";")[0] !== "application/x-ndjson") {
    return Stream.fail(new IssuerUnavailable())
  }

  return response.stream.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.timeoutOrElse({ duration: "3 minutes", orElse: () => Stream.fail(new IssuerUnavailable()) }),
    Stream.mapEffect((line) => Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(line)),
    Stream.mapEffect((value) => readValue(value, binding)),
    Stream.mapError(() => new IssuerUnavailable())
  )
}
