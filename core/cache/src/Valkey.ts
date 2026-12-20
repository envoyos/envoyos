/**
 * Optional authenticated cache transport with bounded command latency.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as NodeRedis from "@effect/platform-node/NodeRedis"
import {
  Config,
  Context,
  Deferred,
  Effect,
  Exit,
  FileSystem,
  Layer,
  Metric,
  Option,
  Redacted,
  Ref,
  Schedule,
  Schema,
  Scope
} from "effect"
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
 * No Valkey connection is open yet. Callers treat it like any other remote failure: a cache miss, a local
 * fallback or an unavailable transport.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class CacheUnavailable extends Schema.TaggedError<CacheUnavailable>()("CacheUnavailable", {}) {}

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

const password = Effect.gen(function*() {
  const path = yield* Config.option(Config.String("VALKEY_PASSWORD_FILE"))
  if (Option.isNone(path)) return yield* Config.Redacted("VALKEY_PASSWORD")

  const fs = yield* FileSystem.FileSystem
  return Redacted.make((yield* fs.readFileString(path.value)).trimEnd())
})

/**
 * Opens the connection in a background fiber and keeps retrying a failed attempt, from 1 second up to every
 * 30 seconds. Commands fail with `CacheUnavailable` until a connection is open and time out after 150 ms, so a
 * command never waits for a connection attempt. `ready` waits for the first open connection, for one-shot probes.
 *
 * @internal
 */
export const connectWith = Effect.fnUntraced(function*<E>(layer: Layer.Layer<Redis.Redis, E>) {
  const parent = yield* Effect.scope
  const client = yield* Ref.make(Option.none<Redis.Redis["Service"]>())
  const ready = yield* Deferred.make<void>()
  const connected = Metric.gauge("platform_cache_remote_connected")
  yield* Metric.update(connected, 0)

  const open = Effect.gen(function*() {
    const scope = yield* Scope.fork(parent)
    const context = yield* Layer.buildWithScope(layer, scope).pipe(
      Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
    )

    yield* Ref.set(client, Option.some(Context.get(context, Redis.Redis)))
    yield* Metric.update(connected, 1)
    yield* Deferred.succeed(ready, undefined)
  })

  yield* open.pipe(
    Effect.retry(Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")])),
    Effect.forkScoped
  )

  const current = Effect.flatMap(
    Ref.get(client),
    Option.match({ onNone: () => Effect.fail(new CacheUnavailable()), onSome: Effect.succeed })
  )
  const send = Effect.fnUntraced(function*(command: string, ...args: ReadonlyArray<string>) {
    return yield* (yield* current).send(command, ...args)
  }, Effect.timeout("150 millis"))

  return {
    ready: Deferred.await(ready),
    send,
    publish: (channel: string, message: string) => send("PUBLISH", channel, message),
    subscribe: (channel: string) =>
      Effect.flatMap(current, (redis) => redis.subscribe(channel)).pipe(Effect.timeout("150 millis")),
    get: (key: string) => send("GET", key),
    put: (key: string, value: string, ms: number) => send("SET", key, value, "PX", String(ms))
  }
})

/**
 * Opens an authenticated connection in the current scope, as `connectWith` describes. Node Redis reconnects an open
 * connection by itself and rejects commands while it does.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const connect = Effect.gen(function*() {
  const host = yield* Config.String("VALKEY_HOST").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.Port("VALKEY_PORT").pipe(Config.withDefault(6379))
  const secret = yield* password
  if (Redacted.value(secret).length === 0) return yield* new EmptyPassword()

  // An unavailable cache must not hold up server startup or queue commands during recovery.
  return yield* connectWith(NodeRedis.layer({
    password: Redacted.value(secret),
    socket: { host, port, connectTimeout: 500, reconnectStrategy: () => 1000 },
    disableOfflineQueue: true,
    commandsQueueMaxLength: 128
  }))
})
