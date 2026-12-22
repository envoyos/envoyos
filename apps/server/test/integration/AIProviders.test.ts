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
import { ConfigProvider, Effect, Layer, Redacted, Ref, Schema } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

const token = randomUUID()

const account = randomUUID().replaceAll("-", "")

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

      if (path === "/api.anthropic.com/v1/messages" && request.headers["x-api-key"] === token) {
        const body = yield* request.json.pipe(Effect.orDie)
        const truncated = Schema.is(Schema.Struct({ max_tokens: Schema.Literal(1) }))(body)

        return reply({
          content: [{ type: "text", text: "ok" }],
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
        const multipart = yield* request.text.pipe(Effect.orDie)

        if (multipart.includes("name=\"file\"") && multipart.includes("filename=\"sample.wav\"")) {
          return reply({ text: "heard" })
        }
      }

      if (path === "/api.openai.com/v1/images/generations") return reply({ data: [{ b64_json: "Ynl0ZXM=" }] })

      if (path === "/api.openai.com/v1/embeddings") {
        const body = yield* request.json.pipe(Effect.orDie)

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
        const body = yield* request.text.pipe(Effect.orDie)

        if (body.includes("\"tools\"")) {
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

        return reply({ choices: [{ message: { content: "ok" } }], usage: { prompt_tokens: 5, completion_tokens: 2 } })
      }

      return HttpServerResponse.empty({ status: 404 })
    })
  ),
  { disableListenLog: true, disableLogger: true }
).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

const run = Effect.fnUntraced(function*(provider: Profile["provider"], options: Partial<GatewayRequest> = {}) {
  const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
  const forward: typeof fetch = (url, init) => {
    const original = new URL(String(url))

    return fetch(origin + "/" + original.hostname + original.pathname, init)
  }
  const profile: Profile = {
    name: "example",
    provider,
    model: "test",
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

  return yield* dispatch(request, input, checks, usage, stream ? () => Effect.void : undefined).pipe(
    Effect.provideService(FetchHttpClient.Fetch, forward),
    Effect.provide(settings)
  )
})

layer(receiver)("Model adapters", (it) => {
  it.effect("probes the authenticated model inventory without forwarding redirects or returning provider metadata", () =>
    Effect.gen(function*() {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
      const forward: typeof fetch = (url, init) => {
        const original = new URL(String(url))
        assert.strictEqual(init?.redirect, "manual")
        return fetch(origin + "/" + original.hostname + original.pathname, init)
      }
      const names = yield* discover("anthropic", Redacted.make(token)).pipe(
        Effect.provideService(FetchHttpClient.Fetch, forward)
      )
      assert.deepStrictEqual(names, ["first", "second"])
      const local = yield* discover("ollama").pipe(Effect.provideService(FetchHttpClient.Fetch, forward))
      assert.deepStrictEqual(local, ["local:7b"])
      const denied = yield* Effect.flip(
        discover("openrouter", Redacted.make(token)).pipe(Effect.provideService(FetchHttpClient.Fetch, forward))
      )
      assert.strictEqual(denied.reason, "Unavailable")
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

  it.effect("checks reassembled tool arguments before releasing proposals", () =>
    Effect.gen(function*() {
      const call = (type: string) => run("openai", {
        tools: [{
          name: "suggest",
          description: "Propose a number",
          input: { type: "object", properties: { id: { type } }, required: ["id"] }
        }]
      })

      assert.deepEqual((yield* call("integer")).payload.tools[0]?.input, { id: 2 })
      assert.strictEqual((yield* Effect.flip(call("string"))).reason, "Malformed")
    }).pipe(Effect.provide(FetchHttpClient.layer)))
})
