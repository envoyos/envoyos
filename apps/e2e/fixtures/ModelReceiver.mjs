import { createServer } from "node:http"

createServer((request, response) => {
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
      const valid = request.headers["x-library-key"] &&
        (request.method === "GET" && request.url === "/v1/books?query=ocean" ||
          request.method === "POST" && request.url === "/v1/books" &&
            JSON.parse(Buffer.concat(bytes).toString()).title === "Ocean")
      response.writeHead(valid ? 200 : 400, { "content-type": "application/json" })
      response.end(JSON.stringify({ title: "Ocean" }))
      return
    }

    const { stream, response_format } = JSON.parse(Buffer.concat(bytes).toString())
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
}).listen(4992, "127.0.0.1")
