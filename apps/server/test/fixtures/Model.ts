import { secretHex } from "@envoyos/crypto/Random"
import { Credentials } from "@envoyos/identity/Credentials"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

/** @internal */
export const receiver = Effect.gen(function*() {
  const actor = { owner: OwnerId.make(randomUUID()), trace: randomUUID(), apps: ["alpha"], fresh: true }
  const token = randomUUID()
  const calls: Array<string> = []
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

      const { model, stream, response_format, input } = JSON.parse(Buffer.concat(chunks).toString())
      calls.push(model)

      if (model === "busy" || model === "down") {
        response.writeHead(model === "busy" ? 429 : 503)
        response.end()
        return
      }

      if (stream) {
        response.writeHead(200, { "content-type": "text/event-stream" })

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
        const embedding = /car|vehicle/.test(input) ? [1, 0] : [0, 1]

        response.end(JSON.stringify({ data: [{ embedding }], usage: { prompt_tokens: 2, total_tokens: 2 } }))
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
          model === "test-agent" ? { action: "answer", answer: "Ready", tool: -1, arguments: "{}" } : model === "widget"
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
  const services = Credentials.optionalLayer.pipe(Layer.provideMerge(settings), Layer.provide(FileSystem.layerNoop({})))

  return { actor, services, calls, token }
})
