/**
 * Cache provider selection and namespace. It loads no cache client, so every process can read it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, Schema } from "effect"

/**
 * Namespace shared by cached reads and live invalidations.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const cacheConfig = Effect.gen(function*() {
  const provider = yield* Config.Literals(["memory", "valkey", "redis"], "CACHE_PROVIDER").pipe(
    Config.withDefault("memory")
  )
  const profile = provider === "memory" ? "local" as const : provider
  const environment = yield* Config.schema(
    Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,64}$/)),
    "CACHE_ENV"
  ).pipe(Config.withDefault("development"))
  return { profile, environment }
})

/**
 * Loads the Valkey client on first use. Call it only on the branch that runs a remote provider, so a memory-only
 * process never loads Node Redis.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const connectValkey = Effect.flatMap(
  Effect.promise(() => import("./Valkey.ts")),
  (valkey) => valkey.connect
)
