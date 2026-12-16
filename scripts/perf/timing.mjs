// Loaded only in the disposable images. Never capture URL, SQL, arguments or response bodies.
import { AsyncLocalStorage } from "node:async_hooks"
import { randomUUID } from "node:crypto"
import { Server } from "node:http"
import { registerHooks } from "node:module"
const scope = new AsyncLocalStorage()
const emit = Server.prototype.emit
Server.prototype.emit = function(event, ...args) {
  if (event !== "request") return emit.call(this, event, ...args)
  const [, res] = args
  const start = performance.now()
  const counters = {}
  const write = res.writeHead
  res.writeHead = function(...params) {
    counters.server = performance.now() - start
    res.setHeader("server-timing", Object.entries(counters).map(([k, v]) => k + ";dur=" + v.toFixed(3)).join(", "))
    res.setHeader("x-bench", randomUUID())
    return write.apply(this, params)
  }
  return scope.run(counters, () => emit.call(this, event, ...args))
}
function measure(key) {
  const current = scope.getStore()
  const start = performance.now()
  return () => {
    if (current) current[key] = (current[key] ?? 0) + performance.now() - start
  }
}
globalThis.benchEffect = (E, key, task) => E.suspend(() => {
  const end = measure(key)
  return E.ensuring(task, E.sync(end))
})
globalThis.benchEncode = (value) => {
  const end = measure("encode")
  try {
    return JSON.stringify(value)
  } finally {
    end()
  }
}
globalThis.benchPool = measure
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
