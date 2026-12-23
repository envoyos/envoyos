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
import { createHash } from "node:crypto"
import { BlockList, isIP, SocketAddress } from "node:net"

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
  // Only the ceremonies anyone may start count here. The owner's pairing review would otherwise share their
  // aggregate, so an anonymous flood could lock the owner out of approving a device.
  return path.startsWith("/worker/") ? "worker" : method === "POST" &&
      ["/identity/begin", "/identity/finish", "/identity/password"].includes(path)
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

// Cloudflare reaches the origin either through a tunnel on the private network or from its published edge ranges
// (https://www.cloudflare.com/ips/). Any other peer could set `cf-connecting-ip` to a fresh value on every request.
const cloudflarePeers = new BlockList()
for (
  const [address, prefix] of [
    ["10.0.0.0", 8],
    ["172.16.0.0", 12],
    ["192.168.0.0", 16],
    ["127.0.0.0", 8],
    ["173.245.48.0", 20],
    ["103.21.244.0", 22],
    ["103.22.200.0", 22],
    ["103.31.4.0", 22],
    ["141.101.64.0", 18],
    ["108.162.192.0", 18],
    ["190.93.240.0", 20],
    ["188.114.96.0", 20],
    ["197.234.240.0", 22],
    ["198.41.128.0", 17],
    ["162.158.0.0", 15],
    ["104.16.0.0", 13],
    ["104.24.0.0", 14],
    ["172.64.0.0", 13],
    ["131.0.72.0", 22]
  ] as const
) cloudflarePeers.addSubnet(address, prefix, "ipv4")
for (
  const [address, prefix] of [
    ["::1", 128],
    ["fc00::", 7],
    ["2400:cb00::", 32],
    ["2606:4700::", 32],
    ["2803:f800::", 32],
    ["2405:b500::", 32],
    ["2405:8100::", 32],
    ["2a06:98c0::", 29],
    ["2c0f:f248::", 32]
  ] as const
) cloudflarePeers.addSubnet(address, prefix, "ipv6")

// IPv4-mapped IPv6 addresses count as their IPv4 address. A host usually holds a whole IPv6 /64, so the client is
// the /64 and rotating the interface identifier never yields a fresh budget.
const normalize = (address: string) => {
  if (isIP(address) !== 6) return address

  const expanded = new SocketAddress({ family: "ipv6", address }).address.replace(/^::ffff:(?=\d+\.)/, "")
  if (isIP(expanded) === 4) return expanded

  const [head, tail = ""] = expanded.split("::")
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  const groups = expanded.includes("::")
    ? [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right]
    : left

  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":") + "::/64"
}

/**
 * Returns a hash of the client, read from the configured proxy header or the peer address. An IPv6 client is its /64.
 * In `cloudflare` mode the header counts only from a private or Cloudflare peer.
 * @internal
 */
export const clientKey = RateLimitSettings.useSync(
  ({ client: source, trustedHops }) => (request: HttpServerRequest.HttpServerRequest) => {
    // A dual-stack listener reports an IPv4 peer in its IPv4-mapped form.
    const peer = Option.getOrElse(request.peerAddress, () => "unknown").replace(/^::ffff:(?=\d+\.)/i, "")
    const family = isIP(peer)
    const fromCloudflare = family !== 0 && cloudflarePeers.check(peer, family === 6 ? "ipv6" : "ipv4")
    const value = source === "cloudflare" ?
      fromCloudflare ? request.headers["cf-connecting-ip"] : undefined
      : source === "forwarded" ?
      forwardedClient(request.headers["x-forwarded-for"], trustedHops)
      : peer
    const address = value && isIP(value) ? value : peer

    return sha256Hex(normalize(address))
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

const countScript = `local limit = tonumber(ARGV[1])
for i = 1,2 do
  local n = redis.call('incr', KEYS[i])
  if n == 1 then redis.call('pexpire', KEYS[i], 60000) end
  if n > limit then return redis.call('pttl', KEYS[i]) end
  limit = limit * 10
end
return 0`

// Valkey names a cached script by the SHA-1 of its source.
const countScriptDigest = createHash("sha1").update(countScript).digest("hex")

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
    const keys = [
      "2",
      "workspace:" + environment + ":" + key + ":" + client,
      "workspace:" + environment + ":" + key,
      String(limits[name])
    ]

    // Send the script's digest on the hot path. Valkey answers NOSCRIPT once after a restart, and EVAL loads it again.
    return yield* remote.send("EVALSHA", countScriptDigest, ...keys).pipe(
      Effect.catchIf(
        (error) => error._tag === "RedisError" && String(error.cause).includes("NOSCRIPT"),
        () => remote.send("EVAL", countScript, ...keys)
      )
    ).pipe(
      Effect.map((result) => Math.ceil(Number(result) / 1000)),
      Effect.catchTag("CacheUnavailable", () => durable)
    )
  }, Effect.mapError((cause) => new AdmissionUnavailable({ cause })))
})
