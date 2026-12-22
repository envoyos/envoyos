/**
 * Caller and aggregate request budgets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { cacheConfig, connectValkey } from "@envoyos/cache/CacheConfig"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { capacity } from "@envoyos/limits/Policy"
import { Effect, Option, Schema } from "effect"
import type { HttpServerRequest } from "effect/http"
import { isIP, SocketAddress } from "node:net"

import { type rateLimitBuckets, RateLimitSettings } from "../../config/RateLimitSettings.ts"
import { charge } from "./Sensitive.ts"

const defaults = {
  worker: 1200,
  security: 30,
  bootstrap: 120,
  read: 600,
  write: 120,
  docs: 60,
  webhooks: 120,
  mcp: 120,
  oauth: 30,
  installed: 1200,
  // Each open tab reports every 5 seconds, so twenty tabs fit before reports are refused.
  telemetry: 240
} satisfies Record<typeof rateLimitBuckets[number], number>

function bucket(method: string, path: string) {
  if (
    (method === "GET" || method === "OPTIONS") &&
    (path === "/system/bootstrap/home" || path === "/system/bootstrap/console")
  ) return "bootstrap"

  // Browser reports have their own budget, so open tabs never spend a person's write budget.
  if (method === "POST" && path.endsWith("/telemetry/browser")) return "telemetry"
  if (path.startsWith("/webhooks/")) return "webhooks"
  if (path.startsWith("/oauth/")) return "oauth"
  if (path === "/mcp") return "mcp"
  if (path.startsWith("/installed/")) return "installed"
  return path.startsWith("/worker/") ? "worker" : method === "POST" &&
      ["/identity/begin", "/identity/finish", "/identity/password", "/identity/inspect", "/identity/approve"].includes(
        path
      )
    ? "security"
    : path === "/docs"
    ? "docs"
    : method === "POST"
    ? "write"
    : "read"
}

// Each trusted proxy appends its peer, so the entry the outermost one wrote sits `hops` from the end. Entries further
// left are whatever the client sent, so a forged prefix never moves the chosen entry.
const forwardedClient = (header: string | undefined, hops: number) => {
  const entries = header?.split(",") ?? []
  return entries.at(Math.max(0, entries.length - hops))?.trim()
}

/**
 * Returns a hash of the client address, read from the configured proxy header or the peer address.
 * @internal
 */
export const clientKey = RateLimitSettings.useSync(
  ({ client: source, trustedHops }) => (request: HttpServerRequest.HttpServerRequest) => {
    const peer = Option.getOrElse(request.peerAddress, () => "unknown")
    const value = source === "cloudflare" ?
      request.headers["cf-connecting-ip"]
      : source === "forwarded" ?
      forwardedClient(request.headers["x-forwarded-for"], trustedHops)
      : peer
    const address = value && isIP(value) ? value : peer
    const normalized = isIP(address) === 6
      ? new SocketAddress({ family: "ipv6", address }).address.replace(/^::ffff:(?=\d+\.)/, "")
      : address
    return sha256Hex(normalized)
  }
)

/**
 * Counts requests per process. With `clients: false` only the aggregate per class is counted, for callers that keep the
 * per-client counter in a shared store.
 *
 * @internal
 */
export function admission(limits = defaults, options?: { readonly clients?: boolean | undefined }) {
  const clients = options?.clients ?? true
  const counts = new Map<string, number>()
  let reset = 0

  return (method: string, path: string, now: number, client = "unknown") => {
    if (now >= reset) {
      counts.clear()
      reset = now + 60000
    }

    const key = bucket(method, path)
    const slot = key + ":" + client
    const total = counts.get(key) ?? 0
    const decision = clients
      ? capacity({
        scope: key,
        unit: "requests",
        limit: limits[key],
        settled: counts.get(slot) ?? 0,
        resetsAt: reset
      }, 1)
      : undefined
    if (decision?.blocked || total >= limits[key] * 10) return Math.ceil((reset - now) / 1000)

    if (decision) counts.set(slot, decision.projected)
    counts.set(key, total + 1)
    return 0
  }
}

/**
 * The shared admission store could not count a request. Ingress answers 503 with `retry-after: 1`.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class AdmissionUnavailable extends Schema.TaggedError<AdmissionUnavailable>()("AdmissionUnavailable", {
  cause: Schema.Defect()
}) {}

/**
 * Selects the counter at startup. Valkey keeps both counters. Postgres keeps only the per-client counter, so a request
 * writes one row, and each process counts the aggregate in memory. Valkey mode counts in Postgres until Valkey first
 * connects. A store failure fails with `AdmissionUnavailable`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const admissionLayer = Effect.fnUntraced(function*(localDevelopment: boolean) {
  const settings = yield* RateLimitSettings
  const mode = settings.provider
  const remote = mode === "valkey" ? yield* connectValkey : undefined
  const { environment } = yield* cacheConfig
  // A full reload in dev reopens the live stream and refreshes every mounted query.
  const limits = { ...defaults, read: localDevelopment ? 1800 : defaults.read, ...settings.limits }
  const local = admission(limits)
  const demo = admission(limits)
  const totals = admission(limits, { clients: false })
  const demoTotals = admission(limits, { clients: false })
  return Effect.fnUntraced(function*(method: string, path: string, now: number, client: string, fixture = false) {
    if (mode === "memory") return (fixture ? demo : local)(method, path, now, client)
    const name = bucket(method, path)
    const key = (fixture ? "http:demo:" : "http:") + name
    const durable = Effect.gen(function*() {
      const delay = yield* charge(key, limits[name], client, { aggregate: false })

      return delay || (fixture ? demoTotals : totals)(method, path, now)
    })
    if (!remote) return yield* durable

    // A server can start before Valkey accepts connections, so Postgres counts until the first connection opens.
    // Once Valkey has connected, a failed count fails closed.
    return yield* remote.send(
      "EVAL",
      `local limit = tonumber(ARGV[1])
      for i = 1,2 do
        local n = redis.call('incr', KEYS[i])
        if n == 1 then redis.call('pexpire', KEYS[i], 60000) end
        if n > limit then return redis.call('pttl', KEYS[i]) end
        limit = limit * 10
      end
      return 0`,
      "2",
      "workspace:" + environment + ":" + key + ":" + client,
      "workspace:" + environment + ":" + key,
      String(limits[name])
    ).pipe(
      Effect.map((result) => Math.ceil(Number(result) / 1000)),
      Effect.catchTag("CacheUnavailable", () => durable)
    )
  }, Effect.mapError((cause) => new AdmissionUnavailable({ cause })))
})
