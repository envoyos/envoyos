/**
 * Fixed provider origins and bounded Effect HTTP requests. No redirects or propagated trace headers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { ResponseTimeout } from "@envoyos/integrations/OutboundHttp"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import { Effect, Redacted, Ref, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientRequest, type HttpClientResponse } from "effect/http"

import { AIConfig } from "../AIConfig.ts"
import type { Counts } from "../budgets/Price.ts"
import { AIError, reject } from "../Errors.ts"
import { collector } from "../generation/Response.ts"
import type { validators } from "../generation/Structured.ts"
import type { GatewayRequest, Profile } from "../Models.ts"
import * as anthropic from "./anthropic/Request.ts"
import * as cloudflare from "./cloudflare/Endpoint.ts"
import * as compatible from "./compatible/Endpoint.ts"
import { detail } from "./Detail.ts"
import * as google from "./google/Endpoint.ts"
import * as ollama from "./ollama/Endpoint.ts"
import * as openai from "./openai/Request.ts"
import * as openrouter from "./openrouter/Endpoint.ts"

const fixed = {
  anthropic: anthropic.endpoint,
  google: google.endpoint,
  openai: openai.endpoint,
  openrouter: openrouter.endpoint
}

const addressed = { cloudflare: cloudflare.endpoint, compatible: compatible.endpoint, ollama: ollama.endpoint }

/**
 * The origin and API prefix of a profile's provider. Fails with `Denied` for an address the provider's policy refuses.
 *
 * @internal
 */
export const endpoint = Effect.fnUntraced(function*(profile: Pick<Profile, "provider" | "baseUrl">) {
  const { fixture } = yield* AIConfig

  if (fixture !== undefined) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(fixture)) return yield* reject("Denied")

    return fixture + "/v1"
  }

  const { provider, baseUrl } = profile

  return yield* provider === "cloudflare" || provider === "compatible" || provider === "ollama"
    ? addressed[provider](baseUrl)
    : fixed[provider]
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
    input: GatewayRequest,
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
const unconnected: ReadonlySet<string> = new Set([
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

// The key as sent, so an error message that echoes it can be masked.
const credentials = (request: HttpClientRequest.HttpClientRequest) =>
  [request.headers["authorization"]?.replace(/^Bearer /i, ""), request.headers["x-api-key"]].filter((value) =>
    value !== undefined
  )

/**
 * Reads the provider's explanation for a refused request, without credentials or prompt text. The status already
 * decides the failure, so an unreadable or oversized body only leaves the detail out.
 */
const explain = (response: HttpClientResponse.HttpClientResponse, secrets: ReadonlyArray<string>) => {
  let size = 0

  return response.stream.pipe(
    Stream.takeWhile((chunk) => (size += chunk.byteLength) <= 65536),
    Stream.runCollect,
    Effect.map((chunks) => detail(Buffer.concat(chunks).toString(), secrets)),
    Effect.orElseSucceed(() => undefined)
  )
}

const refusal = (status: number): AIError["reason"] => {
  if (status === 429) return "Limited"
  // 503 and Anthropic's 529 refuse the request before work starts. 502 and 504 can hide a completed upstream call.
  if (status === 503 || status === 529) return "Unavailable"
  if (status === 401 || status === 403) return "Denied"

  return status >= 500 ? "Unknown" : "Invalid"
}

/**
 * The streaming options of {@link dispatch}. `idle` is the longest wait, in milliseconds, for the response headers and
 * for each later chunk.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Streaming {
  readonly onText: (text: string) => Effect.Effect<void>
  readonly idle: number
}

// The prompt may have reached the provider, so a stall is `Unknown`, never a free `Unavailable`.
const stalled = (idle: number) => reject("Unknown", "The provider sent nothing for " + idle / 1000 + " seconds.")

/**
 * Consume one complete JSON response or one ordered stream of SSE records.
 * Fails with `Unavailable` only when the provider provably did no work, so a fallback cannot duplicate a charge.
 * A refused request carries the provider's sanitized explanation as `detail`. A stream fails with `Unknown` when it
 * waits longer than `idle` for the headers or for a chunk. The caller bounds the whole call.
 * `usage` holds the billable counts reported so far, also when the response is then rejected or cut off.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fnUntraced(
  function*(
    request: HttpClientRequest.HttpClientRequest,
    input: GatewayRequest,
    checks: Effect.Success<ReturnType<typeof validators>>,
    usage: Ref.Ref<Counts | undefined>,
    streaming?: Streaming | undefined
  ) {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* streaming ?
      client.execute(request).pipe(Effect.timeoutOrElse({
        duration: streaming.idle,
        orElse: () => Effect.fail(stalled(streaming.idle))
      })) :
      client.execute(request)

    if (response.status < 200 || response.status >= 300) {
      const prompts = [input.prompt, ...input.batch?.inputs ?? []]

      return yield* reject(refusal(response.status), yield* explain(response, [...credentials(request), ...prompts]))
    }

    const output = collector(input, checks, Boolean(streaming))
    const bytes = bounded(response.stream)
    const accept = (raw: string) =>
      output.accept(raw).pipe(Effect.ensuring(Effect.suspend(() => Ref.set(usage, output.usage()))))

    if (streaming) {
      const { onText, idle } = streaming

      yield* bytes.pipe(
        Stream.timeoutOrElse({ duration: idle, orElse: () => Stream.fail(stalled(idle)) }),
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
  // A generation can wait minutes for its first byte. The gateway bounds it: the profile's timeout for one reply, the
  // idle timeout and an overall ceiling for a stream.
  Effect.provideService(ResponseTimeout, "10 minutes"),
  Effect.mapError((error) => error instanceof AIError ? error : reject(unsent(error) ? "Unavailable" : "Unknown")),
  outside("ai.dispatch")
)

/**
 * Read the model inventory from the same allowlisted origin used by generation. `baseUrl` is the address of a
 * compatible, Ollama or Cloudflare provider. Fails with `Denied` for a refused key, and with `Invalid` for another
 * refusal, such as a compatible server without a model listing.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const discover = Effect.fn("AI.discover")(
  function*(provider: Profile["provider"], key?: Redacted.Redacted<string>, baseUrl?: string) {
    if (!key && provider !== "ollama") return yield* reject("Denied")
    const base = yield* endpoint({ provider, ...baseUrl !== undefined && { baseUrl } })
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

      if (result.status < 200 || result.status >= 300) {
        const explanation = yield* explain(result, key ? [Redacted.value(key)] : [])

        return yield* reject(result.status >= 500 ? "Unavailable" : refusal(result.status), explanation)
      }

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

    const valid = Schema.is(Profiles.Profile.fields.model)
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
