import { secretHex } from "@envoyos/crypto/Random"
import { Credentials } from "@envoyos/identity/Credentials"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { configs } from "./ServerServices.ts"

// Synonyms share one bucket, so a search for "vehicle" finds a document about a car.
const synonyms: Readonly<Record<string, string>> = {
  vehicle: "car",
  automobile: "car",
  picture: "photo",
  vacation: "holiday",
  bill: "invoice",
  novel: "book"
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

const fnv1a = (text: string) => {
  let hash = 0x811c9dc5

  for (const byte of Buffer.from(text)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0
  }

  return hash
}

/**
 * A normalized bag of hashed words, so texts that share words have a high cosine similarity.
 *
 * @internal
 */
export const fixtureVector = (text: string, size: number) => {
  const vector = Array.from({ length: size }, () => 0)

  for (const word of words(text)) vector[fnv1a(synonyms[word] ?? word) % size] += 1

  const length = Math.hypot(...vector)

  return length ? vector.map((value) => value / length) : vector.map((_, index) => index === 0 ? 1 : 0)
}

/**
 * A loopback provider. Model names choose failures: `missing` answers 404 with an OpenAI error body, `busy` answers
 * 429, `down` answers 503, `steady` streams four chunks 150 ms apart, `tool-agent` calls its first tool with
 * `{ title: "Agenda" }` until a prompt carries a tool result and then answers "Filed", `embed-short` returns one
 * vector fewer than its inputs and `embed-long` returns vectors one element longer than requested. `embeddings` lists
 * the inputs and requested size of every embedding call.
 *
 * @internal
 */
export const receiver = Effect.gen(function*() {
  const actor = { owner: OwnerId.make(randomUUID()), trace: randomUUID(), apps: ["alpha"], fresh: true }
  const token = randomUUID()
  const calls: Array<string> = []
  const embeddings: Array<
    { readonly model: string; readonly inputs: ReadonlyArray<string>; readonly dimensions?: number }
  > = []
  const server = createServer((request, response) => {
    const chunks: Array<Buffer> = []

    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => {
      if (request.url === "/v1/models") {
        const accepted = request.headers["x-api-key"] === token
        response.writeHead(accepted ? 200 : 401, { "content-type": "application/json" })
        response.end(JSON.stringify(accepted ? { data: [{ id: "cloud" }] } : {}))
        return
      }

      const body = Buffer.concat(chunks).toString()
      let parsed
      try {
        parsed = JSON.parse(body)
      } catch {
        // An uncaught throw here would leave the response open and hang the client instead of failing the case.
        response.writeHead(400, { "content-type": "application/json" })
        response.end(JSON.stringify({ error: { type: "invalid_request_error", message: "The body is not JSON." } }))
        return
      }
      const { model, stream, response_format, input, dimensions } = parsed
      calls.push(model)

      if (model === "missing") {
        response.writeHead(404, { "content-type": "application/json" })
        response.end(JSON.stringify({
          error: {
            type: "invalid_request_error",
            code: "model_not_found",
            message: "The model `missing` does not exist."
          }
        }))
        return
      }

      if (model === "busy" || model === "down") {
        response.writeHead(model === "busy" ? 429 : 503)
        response.end()
        return
      }

      if (stream) {
        response.writeHead(200, { "content-type": "text/event-stream" })

        // Four chunks 150 ms apart: slower in total than a short timeout, but never silent for long.
        if (model === "steady") {
          let sent = 0
          const tick = setInterval(() => {
            sent += 1

            if (sent <= 4) {
              response.write("data: {\"choices\":[{\"delta\":{\"content\":\"Part\"}}]}\n\n")
              return
            }

            clearInterval(tick)
            response.end(
              "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":8,\"completion_tokens\":4}}\n\ndata: [DONE]\n\n"
            )
          }, 150)

          response.on("close", () => clearInterval(tick))
          return
        }

        // A metered stream reports its usage first, as Anthropic's message_start does, and then stops sending.
        if (model === "metered") {
          response.write("data: {\"choices\":[],\"usage\":{\"prompt_tokens\":5,\"completion_tokens\":1}}\n\n")
        }

        response.write("data: {\"choices\":[{\"delta\":{\"content\":\"First\"}}]}\n\n")

        if (model === "partial" || model === "metered") return

        response.end(
          "data: {\"choices\":[{\"delta\":{\"content\":\" second\"}}]}\n\ndata: {\"choices\":[],\"usage\":{\"prompt_tokens\":8,\"completion_tokens\":3}}\n\ndata: [DONE]\n\n"
        )
        return
      }

      response.writeHead(200, { "content-type": "application/json" })

      if (model === "truncated") {
        response.end(JSON.stringify({
          choices: [{ message: { content: "Do" }, finish_reason: "length" }],
          usage: { prompt_tokens: 4, completion_tokens: 1 }
        }))
        return
      }

      if (model === "tools") {
        response.end(JSON.stringify({
          choices: [{ message: { tool_calls: [{ id: "call", function: { name: "lookup", arguments: "{}" } }] } }],
          usage: { prompt_tokens: 7, completion_tokens: 4 }
        }))
        return
      }

      if (request.url === "/v1/embeddings") {
        const inputs: ReadonlyArray<string> = typeof input === "string" ? [input] : input
        const size = (dimensions ?? 384) + (model === "embed-long" ? 1 : 0)
        const answered = model === "embed-short" ? inputs.slice(1) : inputs
        const tokens = inputs.reduce((total, text) => total + words(text).length, 0)

        embeddings.push({ model, inputs, ...(dimensions !== undefined && { dimensions }) })
        response.end(JSON.stringify({
          data: answered.map((text, index) => ({ index, embedding: fixtureVector(text, size) })),
          usage: { prompt_tokens: tokens, total_tokens: tokens }
        }))
        return
      }

      if (request.url === "/v1/messages" && request.headers["x-api-key"] === token) {
        response.end(
          JSON.stringify({
            content: [{ type: "text", text: "Anthropic" }],
            usage: { input_tokens: 5, output_tokens: 3 }
          })
        )
        return
      }

      const content = response_format
        ? JSON.stringify(
          model === "test-agent" ?
            { action: "answer", answer: "Ready", tool: -1, arguments: "{}" } :
            model === "tool-agent"
            ? body.includes("reference")
              ? { action: "answer", answer: "Filed", tool: -1, arguments: "{}" }
              : { action: "tool", answer: "", tool: 0, arguments: JSON.stringify({ title: "Agenda" }) } :
            model === "widget"
            ? { title: "Today", blocks: [{ kind: "inbox", label: "Unread", value: 0 }] } :
            model === "filter"
            ? { any: false, rules: [{ field: "status", exclude: false, values: ["failed"] }] }
            : { count: 7 }
        )
        : "Done"

      response.end(
        JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 6, completion_tokens: 2 } })
      )
    })
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () => Effect.sync(() => {
      server.closeAllConnections()
      server.close()
    })
  )

  const address = server.address()

  if (!address || typeof address === "string") return yield* Effect.die("Missing AI fixture address")

  const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
    DEV_VAULT_KEY: secretHex(),
    FIXTURES: "true",
    AI_FIXTURE_ORIGIN: "http://127.0.0.1:" + address.port
  }))
  const services = Layer.merge(Credentials.optionalLayer, Layer.fresh(configs)).pipe(
    Layer.provideMerge(settings),
    Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer])
  )

  return { actor, services, calls, embeddings, token }
})
