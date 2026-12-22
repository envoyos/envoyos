import { createServer } from "node:http"

// Keep in step with apps/server/test/fixtures/Model.ts: the same texts give the same vectors in both receivers.
const synonyms = {
  vehicle: "car",
  automobile: "car",
  picture: "photo",
  vacation: "holiday",
  bill: "invoice",
  novel: "book"
}

const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

const fnv1a = (text) => {
  let hash = 0x811c9dc5

  for (const byte of Buffer.from(text)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0
  }

  return hash
}

const fixtureVector = (text, size) => {
  const vector = Array.from({ length: size }, () => 0)

  for (const word of words(text)) vector[fnv1a(synonyms[word] ?? word) % size] += 1

  const length = Math.hypot(...vector)

  return length ? vector.map((value) => value / length) : vector.map((_, index) => index === 0 ? 1 : 0)
}

// A body that is not JSON answers 400 and leaves the receiver running for the next request.
const parse = (bytes) => {
  try {
    return { ok: true, value: JSON.parse(Buffer.concat(bytes).toString()) }
  } catch {
    return { ok: false }
  }
}

const malformed = (response) => {
  response.writeHead(400, { "content-type": "application/json" })
  response.end(JSON.stringify({ error: "The request body is not JSON." }))
}

const server = createServer((request, response) => {
  const bytes = []

  request.on("data", (chunk) => bytes.push(chunk))
  request.on("end", () => {
    if (request.headers.host === "library.example.com") {
      const host = "https://library.example.com"
      const reply = (value) => {
        response.writeHead(200, { "content-type": "application/json" })
        response.end(JSON.stringify(value))
      }
      if (request.url === "/.well-known/oauth-protected-resource") {
        return reply({ resource: host, authorization_servers: [host] })
      }
      if (request.url === "/.well-known/oauth-authorization-server") {
        return reply({
          issuer: host,
          authorization_endpoint: host + "/authorize",
          token_endpoint: host + "/token",
          revocation_endpoint: host + "/revoke",
          client_id_metadata_document_supported: true,
          scopes_supported: ["books.read", "offline_access"]
        })
      }
      if (request.url === "/token") {
        return reply({
          access_token: crypto.randomUUID(),
          refresh_token: crypto.randomUUID(),
          token_type: "Bearer",
          expires_in: 3600,
          scope: "books.read offline_access"
        })
      }
      if (request.url === "/revoke") return reply({})
      const book = request.method === "POST" && request.url === "/v1/books" ? parse(bytes) : undefined
      if (book && !book.ok) return malformed(response)

      const valid = request.headers["x-library-key"] &&
        (request.method === "GET" && request.url === "/v1/books?query=ocean" || book?.value?.title === "Ocean")
      response.writeHead(valid ? 200 : 400, { "content-type": "application/json" })
      response.end(JSON.stringify({ title: "Ocean" }))
      return
    }

    const body = parse(bytes)
    if (!body.ok || typeof body.value !== "object" || body.value === null) return malformed(response)

    const { model, stream, response_format, input, dimensions } = body.value

    // Model names choose failures: `busy` answers 429, `down` 503, `embed-short` drops one vector and `embed-long`
    // returns vectors one element longer than requested.
    if (model === "busy" || model === "down") {
      response.writeHead(model === "busy" ? 429 : 503)
      response.end()
      return
    }

    if (request.url === "/v1/embeddings") {
      const inputs = typeof input === "string" ? [input] : input
      const size = (dimensions ?? 384) + (model === "embed-long" ? 1 : 0)
      const answered = model === "embed-short" ? inputs.slice(1) : inputs
      const tokens = inputs.reduce((total, text) => total + words(text).length, 0)

      response.writeHead(200, { "content-type": "application/json" })
      response.end(JSON.stringify({
        data: answered.map((text, index) => ({ index, embedding: fixtureVector(text, size) })),
        usage: { prompt_tokens: tokens, total_tokens: tokens }
      }))
      return
    }

    const content = response_format
      ? JSON.stringify({ action: "answer", answer: "Checked", tool: -1, arguments: "{}" })
      : "Checked"
    const usage = { prompt_tokens: 6, completion_tokens: 2 }

    if (stream) {
      response.writeHead(200, { "content-type": "text/event-stream" })
      response.write("data: " + JSON.stringify({ choices: [{ delta: { content } }] }) + "\n\n")
      response.end("data: " + JSON.stringify({ choices: [], usage }) + "\n\ndata: [DONE]\n\n")
      return
    }

    response.writeHead(200, { "content-type": "application/json" })
    response.end(JSON.stringify({ choices: [{ message: { content } }], usage }))
  })
})

// `node ModelReceiver.mjs [port]` listens on 4992 by default. Port 0 picks a free port, and the bound port is printed.
server.listen(Number(process.argv[2] ?? 4992), "127.0.0.1", () => {
  process.stdout.write(server.address().port + "\n")
})
