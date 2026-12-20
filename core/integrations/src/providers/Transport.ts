/**
 * Authenticated JSON transport with fixed hosts, bounded response sizes and sanitized failures.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { platformVersion } from "@envoyos/protocol/Version"
import { Config, type Duration, Effect, Option, Redacted, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { type Credential, type Operation, ProviderError, type Request } from "./Contract.ts"

const base = Effect.fnUntraced(function*(provider: Operation["provider"], origin: string, host: string) {
  if (provider === "workspace") return yield* new ProviderError({ reason: "Denied" })

  const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
  const override = yield* Config.option(Config.String("PROVIDER_FIXTURE_ORIGIN"))

  if (provider !== "google" && provider !== "posthog" && (origin !== host || !/^https:\/\/[a-z.]+$/.test(host))) {
    return yield* new ProviderError({ reason: "Denied" })
  }

  if (fixtures && Option.isSome(override)) {
    const url = URL.parse(override.value)

    if (
      !url || url.origin !== override.value || url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port
    ) {
      return yield* new ProviderError({ reason: "Denied" })
    }

    if (provider !== "posthog" || origin === url.origin) {
      return url.origin
    }

    return yield* new ProviderError({ reason: "Denied" })
  }

  if (provider === "google") {
    if (origin !== "https://www.googleapis.com" || !/^https:\/\/[a-z]+\.googleapis\.com$/.test(host)) {
      return yield* new ProviderError({ reason: "Denied" })
    }

    return host
  }

  if (provider !== "posthog") return origin

  const configured = yield* Config.String("POSTHOG_ORIGINS").pipe(Config.withDefault(""))
  const url = URL.parse(origin)

  if (
    !url || url.protocol !== "https:" || url.origin !== origin ||
    !["https://us.posthog.com", "https://eu.posthog.com", ...configured.split(",").map((item) => item.trim())].includes(
      origin
    )
  ) {
    return yield* new ProviderError({ reason: "Denied" })
  }

  return origin
}, Effect.catchTag("ConfigError", () => Effect.fail(new ProviderError({ reason: "Denied" }))))

/**
 * Sends one request without following redirects or propagating private URL parameters to traces. A request that
 * outlives `timeout` fails `Unknown` for a write and `Temporary` for a read.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const send = Effect.fn("Provider.send")(function*(
  provider: Operation["provider"],
  credential: Credential,
  host: string,
  request: Request,
  write = false,
  timeout: Duration.Input = "12 seconds"
) {
  yield* Effect.annotateCurrentSpan("provider", provider)

  const origin = yield* base(provider, credential.origin, host)
  const url = URL.parse(request.path, origin)

  if (
    !url || url.origin !== origin || url.pathname !== request.path || url.username || url.password || url.search ||
    url.hash
  ) {
    return yield* new ProviderError({ reason: "Denied" })
  }

  for (const [name, value] of Object.entries(request.query ?? {})) {
    if (value !== undefined) url.searchParams.set(name, String(value))
  }

  const http = HttpClientRequest.make(request.method ?? "GET")(url).pipe(
    provider === "anthropic"
      ? HttpClientRequest.setHeaders({
        "x-api-key": Redacted.value(credential.token),
        "anthropic-version": "2023-06-01"
      })
      : HttpClientRequest.bearerToken(credential.token),
    HttpClientRequest.setHeader("user-agent", "EnvoyOS/" + platformVersion),
    HttpClientRequest.setHeader("accept", "application/json")
  )
  const outgoing = request.body === undefined
    ? http
    : yield* HttpClientRequest.bodyJson(http, request.body).pipe(
      Effect.mapError(() => new ProviderError({ reason: "Invalid" }))
    )

  const failureReason = write ? "Unknown" : "Temporary"

  return yield* Effect.scoped(Effect.gen(function*() {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(outgoing)
    const status = response.status

    if (status === 401) {
      return yield* new ProviderError({ reason: "Unauthorized" })
    }

    if (status === 403) {
      return yield* new ProviderError({ reason: "Denied" })
    }

    if (status === 404) {
      return yield* new ProviderError({ reason: "Missing" })
    }

    if (status === 429) {
      const after = Number(response.headers["retry-after"])

      return yield* new ProviderError({
        reason: "Limited",
        retryAfter: Number.isSafeInteger(after) && after > 0 ? Math.min(after, 86400) : 60
      })
    }

    if (status >= 500 || status === 408) {
      return yield* new ProviderError({ reason: failureReason })
    }

    if (status < 200 || status >= 300) {
      return yield* new ProviderError({ reason: "Rejected" })
    }

    if (status === 204) {
      return {} as Schema.JsonObject
    }

    const chunks: Array<Uint8Array> = []
    let size = 0

    yield* Stream.runForEach(response.stream, (bytes) => {
      size += bytes.length

      if (size > 4 * 1024 * 1024) {
        return Effect.fail(write ? new ProviderError({ reason: "Unknown" }) : new ProviderError({ reason: "Rejected" }))
      }

      chunks.push(bytes)

      return Effect.void
    })

    if (!size) {
      return {} as Schema.JsonObject
    }

    const raw = Buffer.concat(chunks).toString()

    if (raw.includes(Redacted.value(credential.token))) {
      return yield* (write ? new ProviderError({ reason: "Unknown" }) : new ProviderError({ reason: "Rejected" }))
    }

    const decoded = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(raw).pipe(
      Effect.mapError(() =>
        write ? new ProviderError({ reason: "Unknown" }) : new ProviderError({ reason: "Rejected" })
      )
    )

    if (provider === "github" && Array.isArray(decoded)) return { items: decoded } as Schema.JsonObject

    if (!Schema.is(Schema.JsonObject)(decoded) || provider === "cloudflare" && decoded.success !== true) {
      return yield* (write ? new ProviderError({ reason: "Unknown" }) : new ProviderError({ reason: "Rejected" }))
    }

    return decoded
  })).pipe(
    Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
    Effect.provideService(HttpClient.TracerPropagationEnabled, false),
    Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
    Effect.provide(FetchHttpClient.layer),
    Effect.timeout(timeout),
    Effect.mapError((error) => error instanceof ProviderError ? error : new ProviderError({ reason: failureReason }))
  )
}, outside("integrations.request"))
