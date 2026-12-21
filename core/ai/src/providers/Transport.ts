/**
 * Fixed provider origins and bounded Effect HTTP requests. No redirects or propagated trace headers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { ResponseTimeout } from "@envoyos/integrations/OutboundHttp"
import * as AI from "@envoyos/protocol/AI"
import { Config, Effect, Redacted, Ref, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientRequest } from "effect/http"

import type { Counts } from "../budgets/Price.ts"
import { AIError, reject } from "../Errors.ts"
import { collector } from "../generation/Response.ts"
import type { validators } from "../generation/Structured.ts"
import type { Call, Profile } from "../Models.ts"
import * as anthropic from "./anthropic/Request.ts"
import * as cloudflare from "./cloudflare/Endpoint.ts"
import * as compatible from "./compatible/Endpoint.ts"
import * as google from "./google/Endpoint.ts"
import * as ollama from "./ollama/Endpoint.ts"
import * as openai from "./openai/Request.ts"
import * as openrouter from "./openrouter/Endpoint.ts"

const adapters = { anthropic, cloudflare, compatible, google, ollama, openai, openrouter }

const endpoint = Effect.fnUntraced(function*(profile: Pick<Profile, "provider">) {
  const fixtures = yield* Config.Boolean("FIXTURES").pipe(Config.withDefault(false))
  const fixture = yield* Config.String("AI_FIXTURE_ORIGIN").pipe(Config.withDefault(""))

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
    input: Call,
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

// Each code means the socket never connected, so the provider cannot have received the prompt.
const unconnected = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT"
])

const unsent = (error: unknown) => {
  if (!HttpClientError.isHttpClientError(error) || error.reason._tag !== "TransportError") return false

  // Fetch wraps the socket error in a TypeError.
  const socket = error.reason.cause instanceof Error ? error.reason.cause.cause : undefined
  const code = socket instanceof Error && "code" in socket ? socket.code : undefined

  return typeof code === "string" && unconnected.has(code)
}

function bounded<E>(stream: Stream.Stream<Uint8Array, E>) {
  let size = 0
  return stream.pipe(Stream.tap((chunk) => {
    size += chunk.byteLength
    return size <= 16777216 ? Effect.void : Effect.fail(reject("Malformed"))
  }))
}

/**
 * Consume one complete JSON response or one ordered stream of SSE records.
 * Fails with `Unavailable` only when the provider provably did no work, so a fallback cannot duplicate a charge.
 * `usage` holds the billable counts reported so far, also when the response is then rejected or cut off.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fnUntraced(
  function*(
    request: HttpClientRequest.HttpClientRequest,
    input: Call,
    checks: Effect.Success<ReturnType<typeof validators>>,
    usage: Ref.Ref<Counts | undefined>,
    onText?: ((text: string) => Effect.Effect<void>) | undefined
  ) {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(request)

    if (response.status === 429) return yield* reject("Limited")
    // 503 and Anthropic's 529 refuse the request before work starts. 502 and 504 can hide a completed upstream call.
    if (response.status === 503 || response.status === 529) return yield* reject("Unavailable")
    if (response.status === 401 || response.status === 403) return yield* reject("Denied")
    if (response.status < 200 || response.status >= 300) {
      return yield* reject(response.status >= 500 ? "Unknown" : "Invalid")
    }

    const output = collector(input, checks, Boolean(onText))
    const bytes = bounded(response.stream)
    const accept = (raw: string) =>
      output.accept(raw).pipe(Effect.ensuring(Effect.suspend(() => Ref.set(usage, output.usage()))))

    if (onText) {
      yield* bytes.pipe(
        Stream.decodeText(),
        Stream.splitLines,
        Stream.runForEach(Effect.fnUntraced(function*(line) {
          if (!line.startsWith("data:")) return

          const delta = yield* accept(line.slice(5).trim())

          if (delta) yield* onText(delta)
        }))
      )
    } else {
      const chunks = yield* Stream.runCollect(bytes)

      yield* accept(Buffer.concat(chunks).toString())
    }

    return yield* output.finish()
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  // A generation can wait minutes for its first byte. The gateway bounds it with the profile's timeout.
  Effect.provideService(ResponseTimeout, "10 minutes"),
  Effect.mapError((error) => error instanceof AIError ? error : reject(unsent(error) ? "Unavailable" : "Unknown")),
  outside("ai.dispatch")
)

/**
 * Read the model inventory from the same allowlisted origin used by generation.
 * Some compatible servers expose no model listing.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const discover = Effect.fn("AI.discover")(
  function*(provider: Profile["provider"], key?: Redacted.Redacted<string>) {
    if (!key && provider !== "ollama") return yield* reject("Denied")
    const base = yield* endpoint({ provider })
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const get = Effect.fnUntraced(function*(url: string) {
      const request = HttpClientRequest.get(url)
      const result = yield* client.execute(
        !key ? request : provider === "anthropic" ?
          HttpClientRequest.setHeaders(request, {
            "x-api-key": Redacted.value(key),
            "anthropic-version": "2023-06-01"
          }) :
          HttpClientRequest.bearerToken(request, key)
      )

      if (result.status === 429) return yield* reject("Limited")
      if (result.status < 200 || result.status >= 300) return yield* reject("Unavailable")

      const chunks = yield* Stream.runCollect(bounded(result.stream))
      return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))(Buffer.concat(chunks).toString())
    })

    // OpenRouter's inventory is public. Verify the key separately.
    if (provider === "openrouter") yield* get(base + "/key")

    const body = yield* get(provider === "cloudflare" ? base.replace(/\/v1$/, "/models/search") : base + "/models")
    const records = Schema.Array(Schema.Struct({ id: Schema.String }))
    const entries = provider === "cloudflare" ?
      (yield* Schema.decodeUnknownEffect(
        Schema.Struct({ result: Schema.Array(Schema.Struct({ name: Schema.String })) })
      )(body)).result.map((row) => row.name) :
      (yield* Schema.decodeUnknownEffect(Schema.Struct({ data: records }))(body)).data.map((row) => row.id)

    const valid = Schema.is(AI.profile.fields.model)
    return [...new Set(entries.filter((name) => valid(name) && (!key || !name.includes(Redacted.value(key)))))].slice(
      0,
      1000
    )
      .sort()
  },
  Effect.timeout("10 seconds"),
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  Effect.mapError((error) => error instanceof AIError ? error : reject("Unavailable")),
  outside("ai.discover")
)
