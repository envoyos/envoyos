/**
 * Bounded subprocess and HTTP transport for operator-selected file processors.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { processingLimit } from "@envoyos/storage/Contract"
import { Effect, Option, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { ProcessingSettings } from "../../config/ProcessingSettings.ts"

/**
 * Never include remote response bodies, stderr or file contents in failures.
 * `Unconfigured` means the operator disabled the provider or omitted its tool or settings, so retrying cannot help.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ProcessingError extends Schema.TaggedError<ProcessingError>()("ProcessingError", {
  reason: Schema.Literals(["InvalidInput", "Unavailable", "Unconfigured", "Infected", "TooLarge", "Denied"])
}) {}

/**
 * Bound input and output even if a worker never closes its stream.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const collect = Effect.fnUntraced(function*<E, R>(stream: Stream.Stream<Uint8Array, E, R>) {
  let bytes = 0
  const chunks: Array<Uint8Array> = []

  yield* Stream.runForEach(stream, (chunk) => {
    bytes += chunk.length
    if (bytes > processingLimit) return Effect.fail(new ProcessingError({ reason: "TooLarge" }))

    chunks.push(chunk)
    return Effect.void
  })

  return Buffer.concat(chunks)
})

/**
 * Run a fixed executable with file bytes on stdin and no shell.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const local = Effect.fnUntraced(function*(name: string, args: Array<string>, bytes: Uint8Array) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(ChildProcess.make(name, args, {
    stdin: Stream.succeed(bytes),
    stderr: "ignore"
  })).pipe(
    Effect.mapError((error) =>
      error.reason._tag === "NotFound" ? new ProcessingError({ reason: "Unconfigured" }) : error
    )
  )
  const output = yield* collect(child.stdout)
  const code = yield* child.exitCode

  if (name === "clamscan" && code === 1) return yield* new ProcessingError({ reason: "Infected" })
  if (code !== 0) return yield* new ProcessingError({ reason: "Unavailable" })

  return output
}, Effect.scoped)

/**
 * Avoid forwarding credentials or tracing sensitive query strings.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const request = Effect.fnUntraced(
  function*(req: HttpClientRequest.HttpClientRequest) {
    const url = URL.parse(req.url)
    if (!url || (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "127.0.0.1"))) {
      return yield* new ProcessingError({ reason: "Denied" })
    }

    // Forward trace context without recording the signed URL, headers or query parameters.
    const span = yield* Effect.currentSpan.pipe(Effect.option)
    const traced = Option.match(span, {
      onNone: () => req,
      onSome: ({ traceId, spanId, sampled }) =>
        HttpClientRequest.setHeader(req, "traceparent", "00-" + traceId + "-" + spanId + (sampled ? "-01" : "-00"))
    })
    const response = yield* HttpClient.execute(traced).pipe(Effect.flatMap(HttpClientResponse.filterStatusOk))

    return yield* collect(response.stream)
  },
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.timeout("15 seconds"),
  Effect.withSpan("Processing.request", { kind: "client" })
)

/**
 * Dedicated worker endpoints share a binary request contract.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const worker = Effect.fnUntraced(
  function*(operation: "thumbnail" | "pdf" | "scan" | "cloudflare", bytes: Uint8Array) {
    const settings = yield* ProcessingSettings
    const cloudflare = operation === "cloudflare"
    const { url, token } = cloudflare ? settings.cloudflareImages : settings.worker
    if (Option.isNone(url) || Option.isNone(token)) return yield* new ProcessingError({ reason: "Unconfigured" })

    return yield* request(
      HttpClientRequest.post(cloudflare ? url.value : url.value + "/" + operation).pipe(
        HttpClientRequest.bearerToken(token.value),
        HttpClientRequest.bodyUint8Array(bytes)
      )
    )
  }
)
