/**
 * Fixed provider origins and bounded Effect HTTP requests. No redirects or propagated trace headers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as AI from "@envoyos/protocol/AI"
import { Config, Effect, Redacted, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { AIError, reject } from "../Errors.ts"
import { collector } from "../generation/Response.ts"
import type { validators } from "../generation/Structured.ts"
import type { Profile } from "../Models.ts"
import * as anthropic from "./anthropic/Request.ts"
import * as cloudflare from "./cloudflare/Endpoint.ts"
import * as compatible from "./compatible/Endpoint.ts"
import * as google from "./google/Endpoint.ts"
import * as ollama from "./ollama/Endpoint.ts"
import * as openai from "./openai/Request.ts"
import * as openrouter from "./openrouter/Endpoint.ts"

const adapters = { anthropic, cloudflare, compatible, google, ollama, openai, openrouter }

const endpoint = Effect.fnUntraced(function*(profile: Profile) {
  const fixtures = yield* Config.Boolean("ENVOYOS_FIXTURES").pipe(Config.withDefault(false))
  const fixture = yield* Config.String("ENVOYOS_AI_FIXTURE_ORIGIN").pipe(Config.withDefault(""))

  if (fixtures && fixture) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(fixture)) return yield* reject("Denied")

    return fixture + "/v1"
  }

  return yield* adapters[profile.provider].endpoint
})

/**
 * Prepare the request before reserving funds. Authentication never appears in the endpoint.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const prepare = Effect.fnUntraced(
  function*(
    profile: Profile,
    input: typeof AI.request.Type,
    stream: boolean,
    key: Redacted.Redacted<string> | undefined
  ) {
    const base = yield* endpoint(profile)
    const adapter = profile.provider === "anthropic" ? anthropic : openai
    const { body, path } = adapter.build(profile, input, stream)
    const request = HttpClientRequest.post(base + path)

    const authenticated = key ?
      profile.provider === "anthropic" ?
        HttpClientRequest.setHeaders(request, { "x-api-key": Redacted.value(key), "anthropic-version": "2023-06-01" }) :
        HttpClientRequest.bearerToken(request, key) :
      request

    return body instanceof FormData ?
      HttpClientRequest.bodyFormData(authenticated, body) :
      yield* HttpClientRequest.bodyJson(authenticated, body)
  },
  Effect.mapError((error) => error instanceof AIError ? error : reject("Unavailable"))
)

/**
 * Consume one complete JSON response or one ordered stream of SSE records.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fnUntraced(
  function*(
    request: HttpClientRequest.HttpClientRequest,
    input: typeof AI.request.Type,
    checks: Effect.Success<ReturnType<typeof validators>>,
    onText?: ((text: string) => Effect.Effect<void>) | undefined
  ) {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(request)

    if (response.status === 429) return yield* reject("Limited")
    if (response.status === 401 || response.status === 403) return yield* reject("Denied")
    if (response.status < 200 || response.status >= 300) {
      return yield* reject(response.status >= 500 ? "Unknown" : "Invalid")
    }

    const output = collector(input, checks, Boolean(onText))
    let size = 0

    const bytes = response.stream.pipe(Stream.tap((chunk) => {
      size += chunk.byteLength

      return size <= 16777216 ? Effect.void : Effect.fail(reject("Malformed"))
    }))

    if (onText) {
      yield* bytes.pipe(
        Stream.decodeText(),
        Stream.splitLines,
        Stream.runForEach(Effect.fnUntraced(function*(line) {
          if (!line.startsWith("data:")) return

          const delta = yield* output.accept(line.slice(5).trim())

          if (delta) yield* onText(delta)
        }))
      )
    } else {
      const chunks = yield* Stream.runCollect(bytes)

      yield* output.accept(Buffer.concat(chunks).toString())
    }

    return yield* output.finish()
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  Effect.provide(FetchHttpClient.layer),
  Effect.mapError((error) => error instanceof AIError ? error : reject("Unknown"))
)
