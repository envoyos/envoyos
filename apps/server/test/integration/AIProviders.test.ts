/**
 * Tests the model provider adapters against a local stub server.
 */
import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { AIConfig } from "@envoyos/ai/AIConfig"
import type { Counts } from "@envoyos/ai/budgets/Price"
import { validators } from "@envoyos/ai/generation/Structured"
import type { GatewayRequest, Profile } from "@envoyos/ai/Models"
import { discover, dispatch, prepare } from "@envoyos/ai/providers/Transport"
import { ConfigProvider, Effect, Layer, Predicate, Redacted, Ref, Schema } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { recordingFetch } from "../fixtures/Fetch.ts"

const token = randomUUID()

const account = randomUUID().replaceAll("-", "")

const prompt = "Summarize my private diary"

// Each provider's own answer to an unknown model, as documented. The OpenAI-style one echoes the key and the prompt.
const missing = (path: string) => {
  const host = path.split("/")[1]
  const reply = (status: number, body: unknown) => HttpServerResponse.jsonUnsafe(body, { status })

  switch (host) {
    case "api.anthropic.com":
      return reply(404, { type: "error", error: { type: "not_found_error", message: "model: missing" } })
    case "generativelanguage.googleapis.com":
      return reply(400, [{ error: { code: 400, message: "Model missing is not found.", status: "NOT_FOUND" } }])
    case "api.cloudflare.com":
      return reply(400, { success: false, errors: [{ code: 5007, message: "No such model missing or task" }] })
    case "127.0.0.1":
      return reply(404, { error: "model \"missing\" not found, try pulling it first" })
    default:
      return reply(404, {
        error: {
          type: "invalid_request_error",
          code: "model_not_found",
          message: "The model `missing` does not exist.\nRequest \"" + prompt + "\" used key " + token + "."
        }
      })
  }
}

// Anthropic and OpenAI refuse structured output when an object is open or leaves a property out of `required`.
const strict = (schema: unknown): boolean => {
  if (Array.isArray(schema)) return schema.every(strict)
  if (!Predicate.isObject(schema)) return true
  if (
    "properties" in schema && Predicate.isObject(schema.properties) &&
    (!("additionalProperties" in schema) || schema.additionalProperties !== false ||
      !("required" in schema) || !Array.isArray(schema.required) ||
      schema.required.length !== Object.keys(schema.properties).length)
  ) return false

  return Object.values(schema).every(strict)
}

const structured = (text: string) =>
  strict(JSON.parse(text))
    ? "{\"title\":\"Dates\",\"note\":null,\"parts\":[{\"text\":\"One\",\"why\":null}]}"
    : undefined

const receiver = HttpRouter.serve(
  HttpRouter.add(
    "*",
    "/*",
    Effect.fnUntraced(function*(request) {
      const reply = HttpServerResponse.jsonUnsafe
      const path = request.url

      if (request.method === "GET") {
        if (path === "/127.0.0.1/v1/models" && !request.headers.authorization) {
          return reply({ data: [{ id: "local:7b" }] })
        }
        if (path === "/api.anthropic.com/v1/models" && request.headers["x-api-key"] === token) {
          return reply({ data: [{ id: "second", extra: token }, { id: "first" }, { id: token }] })
        }
        if (path === "/openrouter.ai/api/v1/key") return HttpServerResponse.empty({ status: 403 })
        return reply({ data: [] })
      }

      const text = yield* request.text.pipe(Effect.orDie)

      if (text.includes("\"model\":\"missing\"")) return missing(path)

      if (path === "/api.anthropic.com/v1/messages" && request.headers["x-api-key"] === token) {
        const answer = text.includes("\"output_config\"") ? structured(text) : "ok"
        if (!answer) return reply({ error: { message: "additionalProperties must be false" } }, { status: 400 })

        const body: unknown = JSON.parse(text)
        const truncated = Schema.is(Schema.Struct({ max_tokens: Schema.Literal(1) }))(body)

        return reply({
          content: [{ type: "text", text: answer }],
          stop_reason: truncated ? "max_tokens" : "end_turn",
          usage: { input_tokens: 5, output_tokens: 2 }
        })
      }

      if (
        path.startsWith("/127.0.0.1/") ?
          request.headers.authorization !== undefined :
          request.headers.authorization !== "Bearer " + token
      ) return HttpServerResponse.empty({ status: 403 })

      if (path === "/api.openai.com/v1/audio/transcriptions") {
        if (text.includes("name=\"file\"") && text.includes("filename=\"sample.wav\"")) {
          return reply({ text: "heard" })
        }
      }

      if (path === "/api.openai.com/v1/images/generations") return reply({ data: [{ b64_json: "Ynl0ZXM=" }] })

      if (path === "/api.openai.com/v1/embeddings") {
        const body: unknown = JSON.parse(text)

        // An array of inputs answers one vector per input, out of order to prove the gateway sorts them by index.
        return Schema.is(Schema.Struct({ input: Schema.Tuple([Schema.String, Schema.String]) }))(body) ?
          reply({
            data: [{ index: 1, embedding: [0.1, 0.4] }, { index: 0, embedding: [0.3, 0.2] }],
            usage: { prompt_tokens: 2 }
          }) :
          reply({ error: "expected two inputs" })
      }

      if (
        [
          "/api.openai.com/v1/chat/completions",
          "/api.cloudflare.com/client/v4/accounts/" + account + "/ai/v1/chat/completions",
          "/generativelanguage.googleapis.com/v1beta/openai/chat/completions",
          "/openrouter.ai/api/v1/chat/completions",
          "/127.0.0.1/v1/chat/completions",
          "/private.example.org/custom/chat/completions"
        ].includes(path)
      ) {
        if (text.includes("\"tools\"")) {
          const event = (args: string) =>
            "data: " + JSON.stringify({
              choices: [{
                delta: {
                  tool_calls: [
                    { id: "tool", index: 0, function: { name: "suggest", arguments: args } }
                  ]
                }
              }]
            }) + "\n\n"

          return HttpServerResponse.text(event("{\"id\":") + event("2}") + "data: [DONE]\n\n", {
            contentType: "text/event-stream"
          })
        }

        const content = text.includes("\"response_format\"") ? structured(text) : "ok"
        if (!content) return reply({ error: { message: "Invalid schema for response_format" } }, { status: 400 })

        return reply({ choices: [{ message: { content } }], usage: { prompt_tokens: 5, completion_tokens: 2 } })
      }

      return HttpServerResponse.empty({ status: 404 })
    })
  ),
  { disableListenLog: true, disableLogger: true }
).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

const run = Effect.fnUntraced(function*(
  provider: Profile["provider"],
  options: Partial<GatewayRequest> = {},
  model = "test"
) {
  const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
  const forward: typeof fetch = (url, init) => {
    const original = new URL(String(url))

    return fetch(origin + "/" + original.hostname + original.pathname, init)
  }
  const profile: Profile = {
    name: "example",
    provider,
    model,
    apps: ["alpha"],
    aliases: [],
    enabled: true,
    modes: ["text"],
    privacy: ["internal"],
    context: 4096,
    maxTokens: 100,
    streaming: true,
    revision: 1
  }
  const settings = Layer.fresh(AIConfig.layer).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      AI_CLOUDFLARE_ACCOUNT: account,
      AI_COMPATIBLE_BASE: "https://private.example.org/custom"
    }))),
    Layer.orDie
  )

  const input = { profile: profile.name, prompt: "hello", key: randomUUID(), ...options }
  const stream = Boolean(input.tools)
  const checks = yield* validators(input)
  const request = yield* prepare(profile, input, stream, provider === "ollama" ? undefined : Redacted.make(token)).pipe(
    Effect.provide(settings)
  )

  const usage = yield* Ref.make<Counts | undefined>(undefined)

  return yield* dispatch(request, input, checks, usage, stream ? { onText: () => Effect.void, idle: 10000 } : undefined)
    .pipe(
      Effect.provideService(FetchHttpClient.Fetch, forward),
      Effect.provide(settings)
    )
})

layer(receiver)("Model adapters", (it) => {
  it.effect("probes the authenticated model inventory without forwarding redirects or returning provider metadata", () =>
    Effect.gen(function*() {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
      const { fetch: forward, requests } = recordingFetch((request) => {
        const original = new URL(request.url)
        // The inventory probes are bodiless GETs.
        return fetch(origin + "/" + original.hostname + original.pathname, {
          method: request.method,
          headers: request.headers,
          redirect: request.redirect
        })
      })
      const names = yield* discover("anthropic", Redacted.make(token)).pipe(
        Effect.provideService(FetchHttpClient.Fetch, forward)
      )
      assert.deepStrictEqual(names, ["first", "second"])
      const local = yield* discover("ollama").pipe(Effect.provideService(FetchHttpClient.Fetch, forward))
      assert.deepStrictEqual(local, ["local:7b"])
      const denied = yield* Effect.flip(
        discover("openrouter", Redacted.make(token)).pipe(Effect.provideService(FetchHttpClient.Fetch, forward))
      )
      assert.strictEqual(denied.reason, "Denied")
      assert.isNotEmpty(requests)
      assert.deepStrictEqual(requests.filter((request) => request.redirect !== "manual"), [])
    }).pipe(Effect.provide([FetchHttpClient.layer, AIConfig.layer])))

  it.effect("uses provider-specific paths and credentials, including private inference without an API key", () =>
    Effect.gen(function*() {
      for (
        const provider of ["google", "openai", "anthropic", "openrouter", "cloudflare", "ollama", "compatible"] as const
      ) {
        const result = yield* run(provider)

        assert.strictEqual(result.payload.text, "ok")
        assert.strictEqual(result.counts?.input, 5)
      }
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("explains an unknown model with the provider's code and message, without the key or the prompt", () =>
    Effect.gen(function*() {
      const expected = {
        anthropic: "not_found_error: model: missing",
        google: "NOT_FOUND: Model missing is not found.",
        cloudflare: "5007: No such model missing or task",
        ollama: "model \"missing\" not found, try pulling it first",
        openai: "model_not_found: The model `missing` does not exist. Request \"[redacted]\" used key [redacted].",
        openrouter: "model_not_found: The model `missing` does not exist. Request \"[redacted]\" used key [redacted].",
        compatible: "model_not_found: The model `missing` does not exist. Request \"[redacted]\" used key [redacted]."
      } as const

      for (const provider of Object.keys(expected) as ReadonlyArray<keyof typeof expected>) {
        const error = yield* Effect.flip(run(provider, { prompt }, "missing"))

        assert.deepInclude(error, { reason: "Invalid", detail: expected[provider] })
      }
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("rejects a truncated Anthropic reply even when it contains text", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(run("anthropic", { maxTokens: 1 }))

      assert.strictEqual(error.reason, "Malformed")
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("encodes audio as multipart and separates images and vectors from text", () =>
    Effect.gen(function*() {
      const audio = yield* run("openai", { mode: "transcription", media: { mime: "audio/wav", base64: "Ynl0ZXM=" } })
      const image = yield* run("openai", { mode: "image" })
      const embedding = yield* run("openai", {
        mode: "embedding",
        batch: { inputs: ["one", "two"], dimension: undefined }
      })

      assert.strictEqual(audio.payload.text, "heard")
      assert.strictEqual(image.payload.image, "Ynl0ZXM=")
      assert.deepEqual(embedding.payload.vectors, [[0.3, 0.2], [0.1, 0.4]])
      assert.strictEqual(embedding.counts?.input, 2)
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("sends a schema both strict providers accept and answers in the shape the app asked for", () =>
    Effect.gen(function*() {
      const text = { type: "string", pattern: "^\\S[\\s\\S]*$", maxLength: 80 }
      const schema = {
        type: "object",
        additionalProperties: true,
        required: ["title", "parts"],
        properties: {
          title: text,
          note: text,
          parts: {
            type: "array",
            maxItems: 3,
            items: {
              type: "object",
              additionalProperties: true,
              required: ["text"],
              properties: { text, why: text }
            }
          }
        }
      }

      for (const provider of ["anthropic", "openai"] as const) {
        const { payload } = yield* run(provider, { mode: "structured", schema })
        assert.deepEqual(payload.object, { title: "Dates", parts: [{ text: "One" }] })
      }
    }).pipe(Effect.provide(FetchHttpClient.layer)))

  it.effect("checks reassembled tool arguments before releasing proposals", () =>
    Effect.gen(function*() {
      const call = (type: string) => run("openai", {
        tools: [{
          name: "suggest",
          description: "Propose a number",
          input: {
            type: "object",
            properties: { id: { type }, note: { type: "string", pattern: "^\\S+$" } },
            required: ["id"]
          }
        }]
      })

      // An app's pattern reaches the provider; Core itself never runs one.
      assert.deepEqual((yield* call("integer")).payload.tools[0]?.input, { id: 2 })
      assert.strictEqual((yield* Effect.flip(call("string"))).reason, "Malformed")
    }).pipe(Effect.provide(FetchHttpClient.layer)))
})
