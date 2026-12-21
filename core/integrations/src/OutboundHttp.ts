/**
 * The one HTTP client policy for every request Core sends to a remote service.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"
import { Cause, Context, Duration, Effect, Layer, Schedule } from "effect"
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientRequest } from "effect/http"

/**
 * How long one attempt may wait for response headers. Defaults to 30 seconds. A caller that waits longer by design,
 * such as a model generation, provides its own bound.
 *
 * @stability unstable
 * @category references
 * @since 0.0.1
 */
export const ResponseTimeout = Context.Reference<Duration.Input>("@envoyos/integrations/OutboundHttp/ResponseTimeout", {
  defaultValue: () => "30 seconds"
})

// Only safe methods retry. A repeated write could charge, send or create twice.
const retried: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"])

const backoff = Schedule.exponential("200 millis").pipe(Schedule.jittered)

/**
 * The outbound `HttpClient`, built once per runtime:
 *
 * - each attempt waits at most {@link ResponseTimeout} for response headers;
 * - `GET`, `HEAD` and `OPTIONS` requests without a stream body retry transient transport failures twice, with jittered
 *   exponential backoff from 200 ms;
 * - requests carry `user-agent: EnvoyOS/<version>` unless the caller set one;
 * - spans stay local: trace context never propagates to a remote service. Callers that must keep URLs out of spans
 *   still set `HttpClient.TracerDisabledWhen`.
 *
 * Callers keep their own redirect policy through `FetchHttpClient.RequestInit` and their own overall deadline.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer: Layer.Layer<HttpClient.HttpClient> = Layer.effect(
  HttpClient.HttpClient,
  Effect.map(HttpClient.HttpClient, (client) =>
    client.pipe(
      HttpClient.mapRequest((request) =>
        request.headers["user-agent"] === undefined
          ? HttpClientRequest.setHeader(request, "user-agent", "EnvoyOS/" + platformVersion)
          : request
      ),
      HttpClient.transform((response, request) =>
        Effect.gen(function*() {
          const limit = Duration.fromInputUnsafe(yield* ResponseTimeout)
          const attempt = response.pipe(
            Effect.timeoutOrElse({
              duration: limit,
              orElse: () =>
                Effect.fail(
                  new HttpClientError.HttpClientError({
                    reason: new HttpClientError.TransportError({
                      request,
                      cause: new Cause.TimeoutError("Operation timed out after " + Duration.format(limit)),
                      description: "timed out after " + Duration.format(limit)
                    })
                  })
                )
            })
          )

          if (!retried.has(request.method) || request.body._tag === "Stream") return yield* attempt

          return yield* attempt.pipe(Effect.retry({ while: HttpClient.isTransientError, schedule: backoff, times: 2 }))
        }).pipe(Effect.provideService(HttpClient.TracerPropagationEnabled, false))
      )
    ))
).pipe(Layer.provide(FetchHttpClient.layer))
