/**
 * Optional authenticated cache transport with bounded command latency.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as NodeRedis from "@effect/platform-node/NodeRedis"
import { Config, Context, Effect, Fiber, FileSystem, Layer, Option, Redacted, Schema } from "effect"
import * as Redis from "effect/persistence/Redis"

/**
 * A missing value in the configured Valkey secret.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class EmptyPassword extends Schema.TaggedError<EmptyPassword>()("EmptyValkeyPassword", {}) {}

/**
 * Namespace shared by cached reads and live invalidations.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const cacheConfig = Effect.gen(function*() {
  const provider = yield* Config.Literals(["memory", "valkey", "redis"], "ENVOYOS_CACHE_PROVIDER").pipe(
    Config.withDefault("memory")
  )
  const profile = provider === "memory" ? "local" as const : provider
  const environment = yield* Config.schema(
    Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,64}$/)),
    "ENVOYOS_CACHE_ENV"
  ).pipe(Config.withDefault("development"))
  return { profile, environment }
})

const password = Effect.gen(function*() {
  const path = yield* Config.option(Config.String("ENVOYOS_VALKEY_PASSWORD_FILE"))
  if (Option.isNone(path)) return yield* Config.Redacted("ENVOYOS_VALKEY_PASSWORD")

  const fs = yield* FileSystem.FileSystem
  return Redacted.make((yield* fs.readFileString(path.value)).trimEnd())
})

/**
 * Opens an authenticated connection in the current scope. Reads and writes time out while the server
 * reconnects.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const connect = Effect.gen(function*() {
  const host = yield* Config.String("ENVOYOS_VALKEY_HOST").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.Port("ENVOYOS_VALKEY_PORT").pipe(Config.withDefault(6379))
  const secret = yield* password
  if (Redacted.value(secret).length === 0) return yield* new EmptyPassword()

  // An unavailable cache must not hold up server startup or queue commands during recovery.
  const layer = NodeRedis.layer({
    password: Redacted.value(secret),
    socket: { host, port, connectTimeout: 500, reconnectStrategy: () => 1000 },
    disableOfflineQueue: true,
    commandsQueueMaxLength: 128
  })
  const connection = yield* Effect.forkScoped(Layer.build(layer))
  const client = Fiber.join(connection).pipe(Effect.map((context) => Context.get(context, Redis.Redis)))
  const send = Effect.fnUntraced(function*(command: string, ...args: ReadonlyArray<string>) {
    return yield* (yield* client).send(command, ...args)
  }, Effect.timeout("150 millis"))

  return {
    send,
    publish: (channel: string, message: string) => send("PUBLISH", channel, message),
    subscribe: (channel: string) => Effect.flatMap(client, (redis) => redis.subscribe(channel)),
    get: (key: string) => send("GET", key),
    put: (key: string, value: string, ms: number) => send("SET", key, value, "PX", String(ms))
  }
})
