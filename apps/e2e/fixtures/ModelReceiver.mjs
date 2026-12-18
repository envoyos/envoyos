import { createServer } from "node:http"

createServer((request, response) => {
  const bytes = []

  request.on("data", (chunk) => bytes.push(chunk))
  request.on("end", () => {
    if (request.headers.host === "library.example.com") {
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
