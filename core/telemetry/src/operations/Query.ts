/**
 * Fixed monitoring destinations with response size, timeout and redirect limits.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { reject } from "@envoyos/integrations/Authority"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { Clock, Config, Effect, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

/**
 * Clamp all diagnostic reads to named windows ending at the local clock.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const interval = Effect.fnUntraced(function*(window: typeof Telemetry.window.Type = "15m") {
  const to = yield* Clock.currentTimeMillis
  const duration = { "5m": 300000, "15m": 900000, "1h": 3600000, "6h": 21600000, "24h": 86400000 }[window]
  const from = Math.max(0, to - duration)

  return { from, to }
})

/**
 * No redirect may carry a monitoring credential to a different host.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const execute = Effect.fnUntraced(
  function*(request: HttpClientRequest.HttpClientRequest) {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(request)

    if (response.status !== 200) return yield* reject(response.status === 404 ? "Missing" : "Unavailable")

    const chunks: Array<Uint8Array> = []
    let size = 0

    yield* Stream.runForEach(response.stream, (chunk) => {
      size += chunk.length

      if (size > 2 * 1024 * 1024) return Effect.fail(reject("Unavailable"))

      chunks.push(chunk)

      return Effect.void
    })

    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(Buffer.concat(chunks).toString())
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  Effect.provide(FetchHttpClient.layer),
  Effect.timeout("3 seconds")
)

/**
 * The deployment chooses internal endpoints. Browser parameters cannot change destinations.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const get = Effect.fnUntraced(function*(
  source: "LOKI" | "TEMPO" | "PROMETHEUS",
  path: string,
  query: Readonly<Record<string, string>>
) {
  const address = yield* Config.String("ENVOYOS_" + source + "_URL")
  const url = URL.parse(address)

  if (!url || url.origin !== address || !["http:", "https:"].includes(url.protocol)) return yield* reject("Invalid")

  url.pathname = path
  url.search = new URLSearchParams(query).toString()

  return yield* execute(HttpClientRequest.get(url).pipe(HttpClientRequest.setHeader("accept", "application/json")))
})
