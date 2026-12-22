/**
 * Per-request timing counters preloaded into the benchmark images with `--import`.
 */
// Loaded only in the disposable images. Never capture URL, SQL, arguments or response bodies.
import { randomUUID } from "node:crypto"
import { Server } from "node:http"
import { registerHooks } from "node:module"

// Keyed by the Node request so work is charged to the request whose fiber runs it, not to whichever request
// scheduled a shared batch.
const counters = new WeakMap()
const emit = Server.prototype.emit
Server.prototype.emit = function(event, ...args) {
  if (event !== "request") return emit.call(this, event, ...args)
  const [req, res] = args
  const start = performance.now()
  const values = {}
  counters.set(req, values)
  const write = res.writeHead
  res.writeHead = function(...params) {
    values.server = performance.now() - start
    res.setHeader("server-timing", Object.entries(values).map(([k, v]) => k + ";dur=" + v.toFixed(3)).join(", "))
    res.setHeader("x-bench", randomUUID())
    return write.apply(this, params)
  }
  return emit.call(this, event, ...args)
}
const charge = (fiber, key, start) => {
  const values = counters.get(fiber?.context.mapUnsafe.get("effect/http/HttpServerRequest")?.source)
  if (values) values[key] = (values[key] ?? 0) + performance.now() - start
}
globalThis.benchEffect = (E, key, task) =>
  E.withFiber((fiber) => {
    const start = performance.now()
    return E.ensuring(task, E.sync(() => charge(fiber, key, start)))
  })
// Synchronous patch points run inside a fiber step, so the running fiber identifies the request.
const stopwatch = (key) => {
  const fiber = globalThis["~effect/Fiber/currentFiber"]
  const start = performance.now()
  return () => charge(fiber, key, start)
}
globalThis.benchEncode = (value) => {
  const stop = stopwatch("encode")
  try {
    return JSON.stringify(value)
  } finally {
    stop()
  }
}
// Pool checkout and the borrowed work share one suspend, so the stopwatch stops when the connection arrives.
globalThis.benchPool = stopwatch
// Match the pinned builds exactly. Fail the benchmark if an instrumentation point moves.
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context)
    if (!url.startsWith("file:") || !/\/(PgClient|PgPool|HttpBody|Ingress)\.js$/.test(url)) return loaded
    let source = String(loaded.source)
    function patch(from, to) {
      if (!source.includes(from)) throw Error("Unsupported performance image " + url.split("/").at(-1))
      source = source.replaceAll(from, to)
    }
    if (url.endsWith("/PgClient.js")) {
      for (const call of [
        "query(query, params, prepare)",
        "query(sql, params)",
        "queryValues(sql, params)",
        "queryValues(sql, params, false)"
      ]) {
        patch("this.connection." + call, "globalThis.benchEffect(Effect,\"sql\",this.connection." + call + ")")
      }
      patch(
        "Effect.map(pool.reserve, makeConnection)",
        "Effect.map(globalThis.benchEffect(Effect,\"pool\",pool.reserve), makeConnection)"
      )
    }
    if (url.endsWith("/PgPool.js")) {
      patch(
        "const use = f => Effect.suspend(() => {",
        "const use = work => Effect.suspend(() => {const stop=globalThis.benchPool(\"pool\");const f=c=>{stop();return work(c)};"
      )
    }
    if (url.endsWith("/HttpBody.js")) patch("JSON.stringify(body)", "globalThis.benchEncode(body)")
    if (url.endsWith("/platform/http/Ingress.js")) {
      if (source.includes("auth.owner")) {
        patch("Effect.result(auth.owner)", "Effect.result(globalThis.benchEffect(Effect,\"grant\",auth.owner))")
      } else {
        patch(
          "yield* admit(method, path, start, client, demos?.has(app))",
          "yield* globalThis.benchEffect(Effect,\"admit\",admit(method, path, start, client, demos?.has(app)))"
        )
      }
    }
    return { ...loaded, source }
  }
})
