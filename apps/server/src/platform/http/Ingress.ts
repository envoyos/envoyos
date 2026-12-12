import { randomBytes, randomUUID } from "node:crypto"
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http"
import type { ServerConfig } from "../../config/ServerConfig.ts"
import { admission } from "../ratelimit/Admission.ts"
import { readBody } from "./Body.ts"
import { origins } from "./Origin.ts"

type Handler = (request: Request) => Promise<Response>

export function ingress(config: ServerConfig, handler: Handler): RequestListener {
  const allowed = origins(config)
  const admit = admission()
  let active = 0
  const known = new Set([
    "/docs",
    "/openapi.json",
    "/system/status",
    "/system/applications",
    ...config.apps.map((app) => "/" + app.id + "/example")
  ])
  async function dispatch(req: IncomingMessage, res: ServerResponse) {
    const requestId = randomUUID()
    const traceId = randomBytes(16).toString("hex")
    const spanId = randomBytes(8).toString("hex")
    const method = req.method ?? "GET"
    const start = performance.now()
    const path = (req.url ?? "").split("?")[0]
    const { host, origin } = req.headers
    res.setHeader("X-Request-Id", requestId)
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Vary", "Origin")
    res.once("close", () => {
      process.stdout.write(
        JSON.stringify({
          event: "http",
          requestId,
          traceId,
          method,
          operation: known.has(path)
            ? path
            : path.startsWith("/system/applications/")
            ? "/system/applications/:id"
            : "unmatched",
          status: res.writableFinished ? res.statusCode : 499,
          durationMs: Math.round(performance.now() - start)
        }) + "\n"
      )
    })
    function reject(status: number, tag: string) {
      req.resume()
      res.writeHead(status, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ _tag: tag, requestId }))
    }
    if (
      !/^\/[a-zA-Z0-9./_-]*$/.test(path) || path.includes("..") || path.includes("//") || !allowed(host, path, origin)
    ) return reject(403, "Forbidden")
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin)
      res.setHeader("Access-Control-Expose-Headers", "X-Request-Id")
    }
    const retry = admit(method, path)
    if (retry) {
      res.setHeader("Retry-After", retry)
      return reject(429, "RateLimited")
    }
    if (method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST")
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, traceparent, b3")
      res.writeHead(204).end()
      return
    }
    if (method !== "GET" && method !== "POST") return reject(405, "MethodNotAllowed")
    if (active >= 64) return reject(503, "Unavailable")
    active++
    const cancellation = new AbortController()
    res.once("close", () => cancellation.abort())
    try {
      const headers = new Headers({ "x-request-id": requestId, traceparent: "00-" + traceId + "-" + spanId + "-01" })
      for (const name of ["accept", "content-type", "authorization", "cookie"]) {
        const value = req.headers[name]
        if (typeof value === "string") headers.set(name, value)
      }
      const body = method === "POST" ? await readBody(req) : undefined
      if (body === null) return reject(413, "PayloadTooLarge")
      const request = new Request("https://" + host + req.url, {
        method,
        headers,
        signal: cancellation.signal,
        ...(body ? { body } : {})
      })
      const reply = await handler(request)
      if (reply.status >= 500) {
        process.stderr.write(
          JSON.stringify({ event: "upstream-failure", requestId, traceId, status: reply.status }) + "\n"
        )
        return reject(503, "Unavailable")
      }
      reply.headers.forEach((value, name) => res.setHeader(name, value))
      res.writeHead(reply.status)
      res.end(Buffer.from(await reply.arrayBuffer()))
    } catch (error) {
      if (!cancellation.signal.aborted) {
        process.stderr.write(
          JSON.stringify({
            event: "request-failure",
            requestId,
            traceId,
            kind: error instanceof Error ? error.name : "Unknown"
          }) + "\n"
        )
        if (!res.headersSent) reject(503, "Unavailable")
        else res.destroy()
      }
    } finally {
      active--
    }
  }
  return (request, response) => {
    void dispatch(request, response)
  }
}
