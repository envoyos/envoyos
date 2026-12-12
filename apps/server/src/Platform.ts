import { Effect } from "effect"
import { once } from "node:events"
import { createServer, type RequestListener, type Server } from "node:http"
import type { ServerConfig } from "./config/ServerConfig.ts"

function drain(server: Server) {
  return new Promise<void>((resolve) => {
    const deadline = setTimeout(() => server.closeAllConnections(), 5000)
    server.close(() => {
      clearTimeout(deadline)
      resolve()
    })
  })
}

export const serve = Effect.fn("Platform.serve")(function*(config: ServerConfig, listener: RequestListener) {
  let ready = false
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (request, response) => {
    const health = request.url === "/health/live" || request.url === "/health/ready"
    if (health || !ready) {
      const ok = request.url === "/health/live" || ready
      response.writeHead(ok ? 200 : 503, { "Content-Type": "application/json", "Cache-Control": "no-store" })
      response.end(JSON.stringify({ ok }))
      return
    }
    listener(request, response)
  })
  server.setTimeout(30000, (socket) => socket.destroy())
  yield* Effect.acquireRelease(
    Effect.tryPromise(async () => {
      server.listen(config.port, config.bind)
      await once(server, "listening")
      ready = true
      process.stdout.write(
        JSON.stringify({
          event: "ready",
          port: config.port,
          role: config.role,
          revision: config.revision,
          applications: config.apps.map((app) => app.id)
        }) + "\n"
      )
      return server
    }),
    (active) => Effect.promise(() => {
      ready = false
      process.stdout.write("{\"event\":\"draining\",\"ready\":false}\n")
      return drain(active)
    })
  )
  return yield* Effect.never
})
