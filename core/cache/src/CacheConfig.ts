/**
 * Cache provider selection and namespace. It loads no cache client, so every process can read it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, FileSystem, Option, Redacted, Schema } from "effect"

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

// A mounted password file takes precedence over `VALKEY_PASSWORD`.
const valkeyConnection = Effect.gen(function*() {
  const host = yield* Config.String("VALKEY_HOST").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.Port("VALKEY_PORT").pipe(Config.withDefault(6379))
  const path = yield* Config.option(Config.String("VALKEY_PASSWORD_FILE"))

  if (Option.isNone(path)) return { host, port, password: yield* Config.Redacted("VALKEY_PASSWORD") }

  const fs = yield* FileSystem.FileSystem

  return { host, port, password: Redacted.make((yield* fs.readFileString(path.value)).trimEnd()) }
})

/**
 * Reads the Valkey settings and loads the client on first use. Call it only on the branch that runs a remote
 * provider, so a memory-only process never loads Node Redis.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const connectValkey = Effect.gen(function*() {
  const settings = yield* valkeyConnection
  const valkey = yield* Effect.promise(() => import("./Valkey.ts"))

  return yield* valkey.connect(settings)
})
