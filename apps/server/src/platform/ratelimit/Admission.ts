/**
 * Process-local request budgets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { cacheConfig, connect } from "@envoyos/cache/Valkey"
import { capacity } from "@envoyos/limits/Policy"
import { Config, Effect, Schema } from "effect"

import { charge } from "./Sensitive.ts"

const defaults = { worker: 1200, security: 30, read: 600, write: 120, docs: 60 }
function bucket(method: string, path: string) {
  return path.startsWith("/worker/") ? "worker" : method === "POST" &&
      ["/identity/begin", "/identity/finish", "/identity/inspect", "/identity/approve"].includes(path)
    ? "security"
    : path === "/docs"
    ? "docs"
    : method === "POST"
    ? "write"
    : "read"
}
// Bounds are process-wide. Never trust a caller-supplied IP for quota identity.
/**
 * Creates an admission counter returning the retry delay in seconds or zero.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function admission(limits = defaults) {
  let counts = { worker: 0, security: 0, read: 0, write: 0, docs: 0 }
  let reset = 0

  return (method: string, path: string, now: number) => {
    if (now >= reset) {
      counts = { worker: 0, security: 0, read: 0, write: 0, docs: 0 }
      reset = now + 60000
    }

    const key = bucket(method, path)
    const decision = capacity({
      scope: key,
      unit: "requests",
      limit: limits[key],
      settled: counts[key],
      resetsAt: reset
    }, 1)
    if (decision.blocked) return Math.ceil((reset - now) / 1000)
    counts[key] = decision.projected
    return 0
  }
}

/**
 * Selects the counter at startup. Shared counters fail closed during outages.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const admissionLayer = Effect.gen(function*() {
  const mode = yield* Config.Literals(["memory", "valkey", "postgres"], "RATE_LIMIT_PROVIDER").pipe(
    Config.withDefault("memory")
  )
  const remote = mode === "valkey" ? yield* connect : undefined
  const { environment } = yield* cacheConfig
  const limits = { ...defaults }
  for (const key of Object.keys(defaults) as Array<keyof typeof defaults>) {
    limits[key] = yield* Config.schema(
      Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1000000 })),
      "RATE_LIMIT_" + key.toUpperCase() + "_RPM"
    ).pipe(Config.withDefault(defaults[key]))
  }
  const local = admission(limits)
  const demo = admission(limits)
  return Effect.fnUntraced(function*(method: string, path: string, now: number, fixture = false) {
    if (mode === "memory") return (fixture ? demo : local)(method, path, now)
    const name = bucket(method, path)
    const key = (fixture ? "http:demo:" : "http:") + name
    if (!remote) return yield* charge(key, limits[name])
    const result = yield* remote.send(
      "EVAL",
      "local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('pexpire',KEYS[1],60000) end; if n>tonumber(ARGV[1]) then return redis.call('pttl',KEYS[1]) end; return 0",
      "1",
      "workspace:" + environment + ":" + key,
      String(limits[name])
    )
    return Math.ceil(Number(result) / 1000)
  }, Effect.catch(() => Effect.succeed(1)))
})
